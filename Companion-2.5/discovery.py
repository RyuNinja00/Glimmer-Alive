"""Bounded, public HTTPS search. No generic URL tool, redirects, cookies or proxies."""
import html
import http.client
import ipaddress
import json
import re
import socket
import ssl
import time
import xml.etree.ElementTree as ET
from urllib.parse import quote, urlsplit

from model import Problem

AGENT='GlimmerAlive/3.1 (https://github.com/RyuNinja00/Glimmer-Alive)'
SOURCES=('Bing','Wikipedia')
LIMIT=384*1024

def query(value):
    if not isinstance(value,str) or not 1<=len(value.strip())<=160:
        raise Problem('Enter a short search topic, up to 160 characters.')
    if (not re.fullmatch(r"[\w .,+#'’()&?!:/-]+",value)
            or re.search(r'(?i)https?://|[a-z]:[\\/]|(?:password|token|api key|secret|passcode)\b',value)):
        raise Problem('Use plain topic words without links, paths or credentials.')
    return ' '.join(value.split())

def public_link(url):
    if not isinstance(url,str) or len(url)>1450 or not re.fullmatch(r'https://[A-Za-z0-9.-]+(?:/[!-~]*)?',url):
        return False
    if re.search(r'[\\"<>]|%(?:00|0a|0d)',url,re.I):return False
    host=urlsplit(url).hostname
    return bool(host and len(host)<=253 and re.fullmatch(
        r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',host)
        and not host.endswith(('.local','.internal','.localhost','.test','.invalid','.onion','.home','.lan')))

def addresses(host):
    # Only connect to a vetted address. Do not let a second DNS lookup change it.
    choices=[]
    for family,_,_,_,addr in socket.getaddrinfo(host,443,type=socket.SOCK_STREAM):
        ip=ipaddress.ip_address(addr[0])
        if not ip.is_global or ip.is_multicast or ip.is_reserved or getattr(ip,'ipv4_mapped',None):
            raise ValueError('Non-public address')
        choices.append((family,addr))
    if not choices:raise ValueError('No public address')
    return sorted(choices,key=lambda item:item[0]!=socket.AF_INET)

class PublicHTTPS(http.client.HTTPSConnection):
    def connect(self):
        family,addr=addresses(self.host)[0]
        sock=socket.socket(family,socket.SOCK_STREAM)
        try:
            sock.settimeout(self.timeout)
            sock.connect(addr)
            self.sock=self._context.wrap_socket(sock,server_hostname=self.host)
        except BaseException:
            sock.close()
            raise

def fetch(url,verify=False):
    if not public_link(url):raise ValueError('Invalid destination')
    p=urlsplit(url)
    try:
        import truststore
        context=truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        context=ssl.create_default_context()
    conn=PublicHTTPS(p.hostname,timeout=4 if verify else 7,context=context)
    try:
        path=p.path or '/'
        if p.query:path+='?'+p.query
        conn.request('GET',path,headers={'User-Agent':AGENT,'Accept-Encoding':'identity','Connection':'close'})
        with conn.getresponse() as r:
            if r.status!=200 or r.getheader('Content-Encoding','identity')!='identity':
                raise ValueError('No direct response')
            if verify:
                if r.headers.get_content_type() not in ('text/html','application/xhtml+xml','application/pdf','text/plain'):
                    raise ValueError('Unsupported content type')
                if not r.read(128):raise ValueError('Empty response')
                return True
            body=r.read(LIMIT+1)
            if len(body)>LIMIT:raise ValueError('Oversized search result')
            return body
    finally:conn.close()

def clean(text,limit):
    return ' '.join(re.sub('<[^>]{0,500}>',' ',html.unescape(text or '')).split())[:limit]

def results(provider,term):
    q=quote(term,safe='')
    if provider=='Bing':
        raw=fetch('https://www.bing.com/search?format=rss&q='+q)
        if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('Unexpected XML')
        for item in ET.fromstring(raw).findall('./channel/item')[:10]:
            yield item.findtext('title'),item.findtext('link'),item.findtext('description')
    else:
        raw=fetch('https://en.wikipedia.org/w/rest.php/v1/search/page?limit=6&q='+q)
        for item in json.loads(raw)['pages'][:6]:
            yield item['title'],'https://en.wikipedia.org/wiki/'+quote(item['key'],safe='()_-'),item.get('excerpt')

def words(text):
    return {w.removesuffix('s') if len(w)>4 else w for w in re.findall(r'\w{2,}',text.casefold())
            if w not in ('the','and','of','in','to','for','with','on','about','an','how','from','me','my','this','some')}

FAILURES=(OSError,http.client.HTTPException,ValueError,TypeError,AttributeError,KeyError,ET.ParseError)

def search(term,cancel):
    term=query(term)
    target=words(term)
    if not target:raise Problem('Try a more specific search topic.')
    rows={}
    available=0
    for provider in SOURCES:
        cancel()
        try:
            items=list(results(provider,term))
            available+=1
            for title,url,snippet in items:
                if not public_link(url) or not title or url in rows:continue
                if re.search(r'(?i)\b(?:download|crack|keygen)\b',title) and 'download' not in target:continue
                title,snippet=clean(title,125),clean(snippet,260)
                matches=len(words(title+' '+snippet)&target)
                if not title or matches<min(2,len(target)):continue
                score=matches+len(words(title)&target)+int(term.casefold() in title.casefold())
                rows[url]=dict(title=title,url=url,snippet=snippet,provider=provider,score=score)
        except FAILURES:continue
    if not available:raise Problem('Search providers unavailable. Check your connection and retry. No link saved.')
    verified=[]
    deadline=time.monotonic()+15
    for row in sorted(rows.values(),key=lambda r:r['score'],reverse=True)[:7]:
        cancel()
        if len(verified)>=3 or time.monotonic()>deadline:break
        try:
            if fetch(row['url'],verify=True):verified.append(row)
        except FAILURES:continue
    cancel()
    if not verified:raise Problem('No matching direct links passed the connection check. Try fewer or different words.')
    return verified
