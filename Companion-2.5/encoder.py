"""Local BGE-small-en-v1.5 inference with no model downloads or CUDA initialization."""
from pathlib import Path
import os

def location():
    override=os.getenv('COMPANION_BGE')
    if override:return Path(override)
    for hub in [Path('R:/LocalAI/Models/hub'), Path.home()/'.cache/huggingface/hub']:
        for name in ('unsloth','BAAI'):
            for d in (hub/f'models--{name}--bge-small-en-v1.5/snapshots').glob('*'):
                if all((d/k).is_file() for k in ('model.safetensors','tokenizer.json','config.json')):return d

class Encoder:
    """CPU BERT forward pass, CLS pooling and L2 normalization. Batch only equal lengths."""
    def __init__(self,folder):
        import json
        cfg=json.loads((folder/'config.json').read_bytes())
        if (cfg['model_type'],cfg['hidden_size'],cfg['num_hidden_layers'],cfg['num_attention_heads'])!=('bert',384,12,12):
            raise ValueError('Expected BGE small English v1.5')
        from tokenizers import Tokenizer
        from safetensors.numpy import load_file
        self.tokenizer=Tokenizer.from_file(str(folder/'tokenizer.json'))
        if hasattr(self.tokenizer,'no_padding'):
            self.tokenizer.no_padding()
            self.tokenizer.enable_truncation(max_length=192)
        else:
            # tokenizers 1.x separates configuration and the compiled encoder.
            from tokenizers import Truncation
            self.tokenizer.padding=None
            self.tokenizer.truncation=Truncation(max_length=192)
            self.tokenizer=self.tokenizer.compile()
        self.weights=load_file(str(folder/'model.safetensors'))
        self.eps=cfg['layer_norm_eps']

    def encode(self,text):
        import numpy as np
        from scipy.special import erf
        w=self.weights
        ids=self.tokenizer.encode(text).ids
        def linear(x,path):
            return x@w[path+'.weight'].T+w[path+'.bias']
        def norm(x,path):
            z=x-x.mean(-1,keepdims=True)
            y=z/np.sqrt((z*z).mean(-1,keepdims=True)+self.eps)
            return y*w[path+'.LayerNorm.weight']+w[path+'.LayerNorm.bias']
        x=norm(w['embeddings.word_embeddings.weight'][ids]+w['embeddings.position_embeddings.weight'][:len(ids)]
               +w['embeddings.token_type_embeddings.weight'][0],'embeddings')
        for i in range(12):
            prefix='encoder.layer.'+str(i)+'.'
            q,k,v=[linear(x,prefix+'attention.self.'+name).reshape(len(ids),12,32).transpose(1,0,2)
                   for name in ('query','key','value')]
            scores=(q@k.transpose(0,2,1))*0.1767766952966369
            scores-=scores.max(-1,keepdims=True)
            np.exp(scores,out=scores)
            scores/=scores.sum(-1,keepdims=True)
            context=(scores@v).transpose(1,0,2).reshape(len(ids),384)
            x=norm(x+linear(context,prefix+'attention.output.dense'),prefix+'attention.output')
            h=linear(x,prefix+'intermediate.dense')
            h=0.5*h*(1+erf(h*0.7071067811865476))
            x=norm(x+linear(h,prefix+'output.dense'),prefix+'output')
        vec=x[0]/np.linalg.norm(x[0])
        if not np.isfinite(vec).all():raise ValueError('Bad embedding')
        return vec

