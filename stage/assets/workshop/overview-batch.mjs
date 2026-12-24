// Merge the unmoving opaque surfaces for wide shots only. Actual parts remain in
// the graph for touch picking. Close-ups, walking, selection and camera feeds use
// the originals. No geometry outside this synchronous render call is hidden.
import * as T from 'three';
export function overviewBatch(root,scene,assets){
  const changeable=new Set([...assets].filter(([id])=>/^(parts-hutch|bin-|stock-spine|packing-scale|label-console|wrap-stock|planned-wrap)/.test(id)).map(([,a])=>a.owner));
  root.updateWorldMatrix(true,true);
  const groups=new Map(), originals=[],batches=new T.Group();
  batches.name='Wide view static surfaces';batches.visible=false;scene.add(batches);
  function visit(o){
    if(!o.visible||changeable.has(o)||/Moving |Printhead|Control display|Filament spool|spool windings|heatbed|Textured build plate|PTFE|PEI|glass|cable|tube|work light|ceiling|light strip|follower/i.test(o.name))return;
    const m=o.material,g=o.geometry;
    if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&m?.isMeshStandardMaterial&&
       !m.isMeshPhysicalMaterial&&!m.transparent&&!m.map&&!m.bumpMap&&!m.alphaMap&&!m.vertexColors&&
       !m.roughnessMap&&!m.emissiveMap&&!m.emissive.getHex()&&!m.wireframe&&!m.polygonOffset&&
       g.attributes.position&&g.attributes.normal&&!g.morphAttributes.position&&!o.children.length){
      const key=[m.side,o.castShadow,o.receiveShadow,Math.round(m.roughness*4),Math.round(m.metalness*3)].join('/');
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(o);
    }
    for(const n of o.children)visit(n);
  }
  visit(root);
  const v=new T.Vector3(),matrix=new T.Matrix3();
  for(const list of groups.values()){
    if(list.length<3)continue;
    let vertices=0,count=0;
    for(const o of list){
      const g=o.geometry;vertices+=g.attributes.position.count;count+=g.index?.count??g.attributes.position.count;
    }
    const geo=new T.BufferGeometry(),pos=new Float32Array(vertices*3),norm=new Float32Array(vertices*3),colors=new Float32Array(vertices*3);
    const indices=vertices>65535?new Uint32Array(count):new Uint16Array(count);
    let base=0,idx=0;
    for(const o of list){
      const g=o.geometry,{position,normal}=g.attributes,flip=o.matrixWorld.determinant()<0;
      matrix.getNormalMatrix(o.matrixWorld);
      for(let j=0;j<position.count;j++){
        const at=3*(base+j);
        v.fromBufferAttribute(position,j).applyMatrix4(o.matrixWorld).toArray(pos,at);
        v.fromBufferAttribute(normal,j).applyNormalMatrix(matrix).toArray(norm,at);
        o.material.color.toArray(colors,at);
      }
      const n=g.index?.count??position.count;
      for(let j=0;j<n;j++){
        const k=flip?(j%3===0?j+1:j%3===1?j-1:j):j;
        indices[idx++]=base+(g.index?g.index.getX(k):k);
      }
      base+=position.count;originals.push(o);
    }
    geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(norm,3));
    geo.setAttribute('color',new T.BufferAttribute(colors,3));geo.setIndex(new T.BufferAttribute(indices,1));
    const first=list[0],mat=first.material.clone();mat.vertexColors=true;mat.color.setHex(0xffffff);
    const merged=new T.Mesh(geo,mat);merged.castShadow=first.castShadow;merged.receiveShadow=first.receiveShadow;
    merged.raycast=()=>{};batches.add(merged);
  }
  return draw=>{
    batches.visible=true;
    for(const node of originals)node.visible=false;
    try{draw()}finally{for(const node of originals)node.visible=true;batches.visible=false}
  };
}
