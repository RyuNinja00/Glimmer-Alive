"""Hybrid search over eligible records only. SQL and embeddings never go to disk."""
import hashlib,os,re,sqlite3,threading,time
from collections import OrderedDict
import encoder,life,growth
from model import Problem

# Keep small CPU embeddings from competing with foreground chat and rendering.
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['MKL_NUM_THREADS']='1'
BASE='Keyword search'
def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()
def ref(n):
    return digest(str(n['id'])+'\n'+n['kind']+'\n'+n.get('date',n['at'])+'\n'+n['text'])[:32]

class Index:
    def __init__(self):
        self.lock=threading.RLock()
        self.engine=None
        self.cache=OrderedDict()
        self.failed=False
        self.serial=0
        self.backlog={}
        self.running=False
        self.thread=None
        self.last_query=None
        self.last_scores=None
        self.spans={}
    def shutdown(self):
        self.clear()
        if self.thread:self.thread.join(timeout=5)
    def clear(self):
        with self.lock:
            self.last_query=self.last_scores=None
            self.spans={}
            self.cache.clear()
            self.backlog.clear()
            self.serial+=1
    def status(self):
        if self.failed:return 'Keyword search · BGE unavailable'
        if self.engine is None:return 'Automatic · CPU search loads on demand'
        return 'BGE on CPU + keywords'+(' · indexing' if self.running else '')
    def start(self):
        if self.failed:return False
        if self.engine is None:
            path=encoder.location()
            if not path:raise FileNotFoundError
            self.engine=encoder.Encoder(path)
        return True
    def put(self,key,vec):
        self.cache[key]=vec
        if len(self.cache)>8192:self.cache.popitem(last=False)
    def worker(self):
        while True:
            with self.lock:
                if not self.backlog or self.failed:
                    self.running=False
                    return
                key=next(iter(self.backlog))
                text=self.backlog.pop(key)
                token=self.serial
            try:
                v=self.engine.encode(text)
                with self.lock:
                    if token==self.serial:self.put(key,v)
            except Exception:
                self.failed=True
                self.clear()
    def score_words(self,keys,docs,hashes):
        # Only cache numbers for one large, identically ordered set of texts.
        # Eligibility, recency, priority and final ranking always use current records.
        token=digest(repr(sorted(keys))),hashes
        with self.lock:
            version=self.serial
            if self.last_scores and self.last_scores[0]==token:
                return self.last_scores[1:]
        scores=lexical(keys,docs)
        overlap={i:len(keys&life.words(docs[i]['text'])) for i in scores}
        with self.lock:
            if version==self.serial:self.last_scores=(token,scores,overlap)
        return scores,overlap
    def similarities(self,q,items,hashes=None):
        try:
            if not items or not self.start():return {}
            # A single prompt searches notes and excerpts with the same question.
            key=digest(q)
            with self.lock:
                if not self.last_query or self.last_query[0]!=key:
                    self.last_query=(key,self.engine.encode(q))
                query=self.last_query[1]
            result={}
            # Bound the synchronous work for a large, cold archive.
            with self.lock:
                new=0
                for i,n in enumerate(items[:8192]):
                    k=hashes[i] if hashes is not None else digest(n['text'])
                    if k not in self.cache:
                        if new>=(1 if len(items)>200 else 8):
                            self.backlog[k]=n['text']
                            continue
                        self.backlog.pop(k,None)
                        self.put(k,self.engine.encode(n['text']))
                        new+=1
                    self.cache.move_to_end(k)
                    result[i]=float(query@self.cache[k])
                if self.backlog and not self.running:
                    self.running=True
                    self.thread=threading.Thread(target=self.worker,daemon=True)
                    self.thread.start()
            return result
        except Exception:
            self.failed=True
            self.clear()
            return {}
index=Index()

def general(query):
    return bool(re.fullmatch(r"(?i)(?:hi|hey|hello|good (?:morning|evening|night)|what was (?:it|that) called|what were we talking about|where were we|catch me up|what do you remember about me|tell me about us)[.!? ]*",query.strip()))

def lexical(keys,items):
    keys=sorted(keys)[:32]
    if not keys:return {}
    db=None
    try:
        db=sqlite3.connect(':memory:')
        db.execute('pragma temp_store=memory')
        db.execute('create virtual table hits using fts5(body, tokenize="porter unicode61")')
        db.executemany('insert into hits(rowid,body) values (?,?)',((i+1,n['text']) for i,n in enumerate(items)))
        terms=' OR '.join('"'+k.replace('"','""')+'"' for k in keys)
        return {i-1:-score for i,score in db.execute('select rowid,bm25(hits) from hits where hits match ?', (terms,))}
    except sqlite3.Error:
        return {i:len(common) for i,n in enumerate(items) if (common:=set(keys)&life.words(n['text']))}
    finally:
        if db is not None:db.close()

def search(s,query,items,strict=False,ambient=False):
    import recall
    keys=recall.terms(query)-set("isn't can't let's want need really maybe think just very also again through too right there over get today here like love".split())
    if not items or not keys:return []
    docs=sorted(items,key=lambda n:n['at'],reverse=True)
    hashes=None
    if 200<len(docs)<=50000:
        hashes=tuple(digest(n['text']) for n in docs)
        scores,overlaps=index.score_words(keys,docs,hashes)
    else:
        scores,overlaps=lexical(keys,docs),{}
    semantic=index.similarities(query[:600],docs,hashes) if s.get('semantic',True) else {}
    best=max(scores.values(),default=1) or 1
    ranked=[]
    recent={r['key'] for h in s['history'][-5:] if h.get('mode')=='chat' and h['epoch']==s['epoch'] for r in h.get('sources',[])} if ambient else set()
    for i,n in enumerate(docs):
        similarity=semantic.get(i,0)
        if i not in scores and similarity<(.705 if strict else (.665 if ambient and len(keys)<3 else .615)):continue
        overlap=overlaps[i] if i in overlaps else len(keys&life.words(n['text']))
        reason='words' if i in scores else 'similar meaning'
        if i in scores and similarity>=.615:reason='words and meaning'
        score=(scores.get(i,0)/best)*.62+min(.5,.15*overlap)+max(0,similarity-.45)*3
        if n['kind']=='pinned':score+=.06
        if recent and ref(n) in recent and not overlap:
            score-=.20
            if similarity<.65:continue
        ranked.append((score+growth.priority(n),n,reason))
    ranked.sort(key=lambda r:r[0],reverse=True)
    return ranked

def add_trace(trace,n,reason):
    if trace is None or 'id' not in n:return
    key=ref(n)
    if not any(x['key']==key for x in trace):trace.append(dict(key=key,reason=reason))

def records(s,stamp):
    import core
    return [n for n in s['notes'] if core.current(n,stamp)]+[n for n in s['journal'] if not n['done'] and (n['kind']!='moment' or n['date']<=stamp[:10])]

def card(n,reason):
    return dict(quiet=n.get('quiet',False),feeling=n.get('feeling',''),slot=n.get('slot',''),key=ref(n),id=n['id'],kind=n['kind'],text=n['text'],date=n.get('date',n['at'][:10]),reason=reason,
                evidence=[e['quote'] for e in n.get('evidence',[])[-3:]])

def inspect(s,d,stamp):
    from core import clean
    import continuity
    docs=records(s,stamp)+continuity.lines(s)
    if d['op']=='search':
        return [card(n,why) for _,n,why in search(s,clean(d['text'],300),docs)[:20]]
    h=next((x for x in s['history'] if x['id']==d['id'] and x['mode']=='chat'),None)
    if h is None:raise Problem('That reply is no longer available.')
    available={ref(n):n for n in docs}
    return [card(available[r['key']],r['reason']) for r in h.get('sources',[]) if r['key'] in available]

