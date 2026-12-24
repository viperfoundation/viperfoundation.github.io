#!/usr/bin/env python3
# Run after 3d/ecosystem.py: python3 3d/quantize.py 3d/ecosystem.glb 3d/ecosystem.glb (three.js GLTFLoader reads KHR_mesh_quantization).
# Repack a glb: NORMAL float32 -> int8 normalized (KHR_mesh_quantization), COLOR_0 float32 -> uint16 normalized,
# POSITION float32 -> int16 normalized per mesh, dequantized by a new child node (uniform scale, so normals stay right).
# Idempotent: already-packed attributes are skipped.
import json,struct,sys,array
src,dst=sys.argv[1],sys.argv[2]
b=open(src,'rb').read()
jl=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+jl])
binoff=20+jl+8;blob=b[binoff:binoff+struct.unpack('<I',b[20+jl:24+jl])[0]]
acc=j['accessors'];bv=j['bufferViews']
out=bytearray();newbv=[];remap={}
def add_view(data,stride=None,target=None):
    while len(out)%4: out.append(0)
    v={'buffer':0,'byteOffset':len(out),'byteLength':len(data)}
    if stride: v['byteStride']=stride
    if target: v['target']=target
    out.extend(data);newbv.append(v);return len(newbv)-1
def floats(a):
    a=acc[a];v=bv[a['bufferView']];n={'VEC2':2,'VEC3':3,'VEC4':4,'SCALAR':1}[a['type']]
    assert a['componentType']==5126 and v.get('byteStride',4*n)==4*n
    o=v.get('byteOffset',0)+a.get('byteOffset',0)
    return array.array('f',blob[o:o+4*n*a['count']]),n
done=set();stats={}
for m in j['meshes']:
  for p in m['primitives']:
    at=p['attributes']
    for k in ('NORMAL','COLOR_0'):
      if k not in at or at[k] in done: continue
      ai=at[k];a=acc[ai]
      if a['componentType']!=5126: continue
      f,n=floats(ai);cnt=a['count']
      if k=='NORMAL':
        d=bytearray(4*cnt)
        for i in range(cnt):
          for c in range(n): d[i*4+c]=struct.pack('b',max(-127,min(127,round(f[i*n+c]*127))))[0]
        vi=add_view(bytes(d),4,34962);ct=5120
      else:  # 16-bit keeps dark linear colours free of banding
        d=array.array('H',[0]*(4*cnt))
        for i in range(cnt):
          for c in range(n): d[i*4+c]=max(0,min(65535,round(f[i*n+c]*65535)))
        vi=add_view(d.tobytes(),8,34962);ct=5123
      a.update(bufferView=vi,byteOffset=0,componentType=ct,normalized=True)
      a.pop('min',None);a.pop('max',None);done.add(ai);stats[k]=stats.get(k,0)+1
# POSITION: one uniform int16 grid per mesh (its bounding cube); the mesh moves to a child node that carries the dequantization.
for mi,m in enumerate(j['meshes']):
  ps=[p['attributes']['POSITION'] for p in m['primitives']]
  if any(acc[a]['componentType']!=5126 for a in ps): continue
  lo=[min(acc[a]['min'][c] for a in ps) for c in range(3)];hi=[max(acc[a]['max'][c] for a in ps) for c in range(3)]
  ctr=[(lo[c]+hi[c])/2 for c in range(3)];half=max(hi[c]-lo[c] for c in range(3))/2 or 1.0
  for ai in set(ps):
    f,n=floats(ai);cnt=acc[ai]['count'];d=array.array('h',[0]*(4*cnt))
    for i in range(cnt):
      for c in range(3): d[i*4+c]=max(-32767,min(32767,round((f[i*3+c]-ctr[c])/half*32767)))
    q=[[d[i*4+c] for i in range(cnt)] for c in range(3)]
    acc[ai].update(bufferView=add_view(d.tobytes(),8,34962),byteOffset=0,componentType=5122,normalized=True,min=[min(x) for x in q],max=[max(x) for x in q])
    done.add(ai)
  for nd in list(j['nodes']):
    if nd.get('mesh')==mi:
      j['nodes'].append({'name':nd.get('name','')+'_q','mesh':mi,'translation':ctr,'scale':[half]*3})
      nd.pop('mesh');nd.setdefault('children',[]).append(len(j['nodes'])-1)
  stats['POSITION']=stats.get('POSITION',0)+1
# copy every other accessor's view as is
for i,a in enumerate(acc):
  if i in done or 'bufferView' not in a: continue
  ov=a['bufferView']
  if ov not in remap:
    v=bv[ov];o=v.get('byteOffset',0)
    remap[ov]=add_view(blob[o:o+v['byteLength']],v.get('byteStride'),v.get('target'))
  a['bufferView']=remap[ov]
for im in j.get('images',[]):
  if 'bufferView' in im:
    v=bv[im['bufferView']];o=v.get('byteOffset',0);im['bufferView']=add_view(blob[o:o+v['byteLength']])
j['bufferViews']=newbv
while len(out)%4: out.append(0)
j['buffers']=[{'byteLength':len(out)}]
for key in ('extensionsUsed','extensionsRequired'):
  j[key]=sorted(set(j.get(key,[]))|{'KHR_mesh_quantization'})
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
g=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(out))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(out),0x004E4942)+bytes(out)
open(dst,'wb').write(g);print(stats,len(b),'->',len(g))
