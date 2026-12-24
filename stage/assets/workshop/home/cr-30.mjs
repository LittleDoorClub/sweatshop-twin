import * as THREE from 'three';
import {PRINTER_PARTS} from '../printers.mjs';

// Creality 3DPrintMill CR-30. The stock envelope and printable belt width come from
// Creality's data sheet and setup drawings. Profile widths and fastener offsets are
// estimated from the manual and the in-shop photos. This is a visual fixture.
export const CR30_DIMENSIONS_MM = {width:535, depth:656, height:410, beltWidth:230, usableBeltWidth:200, gantryAngle:45};

export function makeWallMountedCR30() {
  const {width, depth, height} = CR30_DIMENSIONS_MM;
  const [w,d,h] = [width,depth,height].map(n=>n/1000);
  const mount = new THREE.Group(); mount.name = 'Creality CR-30 PrintMill (wall mounted)';
  const build = new THREE.Group(); build.name = 'Stock CR-30 frame'; mount.add(build);
  // Gabe stores the machine on the wall, with the belt front pointing down.
  build.rotation.x = Math.PI / 2;
  const mat = (color,roughness=.62,metalness=.2)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const frame=mat(0x17191c), slot=mat(0x06080a), alloy=mat(0x929497,.38,.43), belt=mat(0x26252a,.92,0),
    rubber=mat(0x111115,.9,0), panel=mat(0x242528,.54), glass=mat(0x22383a,.14,.1);
  function shape(name,g,m,position) {
    const o=new THREE.Mesh(g,m);o.name=name;o.position.fromArray(position);
    o.castShadow=o.receiveShadow=true;build.add(o);return o;
  }
  const box=(name,size,m,position)=>shape(name,new THREE.BoxGeometry(...size),m,position);
  function rail(name,a,b,section) {
    const pos=new THREE.Vector3(...a), end=new THREE.Vector3(...b), axis=end.clone().sub(pos);
    const g=new THREE.Group();
    g.position.copy(pos.addScaledVector(axis,.5));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.clone().normalize());
    build.add(g);
    const core=new THREE.Mesh(new THREE.BoxGeometry(section,axis.length(),section),frame);
    core.name=name;core.castShadow=core.receiveShadow=true;g.add(core);
    for (const sign of [-1,1]) {
      const groove=new THREE.Mesh(new THREE.BoxGeometry(.004,axis.length()*.97,.0008),slot);
      groove.position.z=sign*(section/2+.0002);g.add(groove);
      const side=groove.clone();side.rotation.y=Math.PI/2;side.position.set(sign*(section/2+.0002),0,0);g.add(side);
    }
  }
  const left=-w/2+.038,right=w/2-.038;
  const front=d/2-.02, back=-d/2+.02;
  for(const x of [left,right]) {
    rail('Base longitudinal extrusion',[x,.026,back],[x,.026,front],.035);
    rail('45° V-slot upright',[x,.043,.245],[x,h-.015,-.12],.028);
    rail('Rear brace',[x,.043,-.258],[x,h-.015,-.12],.022);
    for(const z of [front-.033,back+.033])box('Rubber foot',[.044,.012,.034],rubber,[x,.006,z]);
    for(const [y,z] of [[.06,.239],[h-.016,-.12],[.067,-.258]]) {
      box('Steel mounting plate',[.004,.047,.051],frame,[x+Math.sign(x)*.016,y,z]);
      for(const dz of [-.014,.014]) {
        const bolt=shape('Raised hex screw',new THREE.CylinderGeometry(.0036,.0036,.0032,6),alloy,
          [x+Math.sign(x)*.02,y,z+dz]);
        bolt.rotation.z=Math.PI/2;
      }
    }
  }
  for(const z of [front,back])rail('Base transverse extrusion',[left,.026,z],[right,.026,z],.035);
  rail('Top crossbar',[left,h-.015,-.12],[right,h-.015,-.12],.026);
  rail('Print carriage extrusion',[left,.218,.071],[right,.218,.071],.027);
  const beltWidth=CR30_DIMENSIONS_MM.beltWidth/1000;
  box('Textured continuous conveyor belt',[beltWidth,.004,d-.13],belt,[0,.078,-.014]);
  box('Belt support bed',[beltWidth+.035,.014,d-.15],frame,[0,.067,-.012]);
  for(const z of [front-.055,back+.045]) {
    const roller=shape('Conveyor roller',new THREE.CylinderGeometry(.016,.016,beltWidth+.026,28),frame,[0,.061,z]);
    roller.rotation.z=Math.PI/2;
    for(const x of [-.147,.147]) {
      const bearing=shape('Roller bearing',new THREE.CylinderGeometry(.014,.014,.012,20),alloy,[x,.061,z]);
      bearing.rotation.z=Math.PI/2;
    }
  }
  box('Control enclosure',[.086,.095,.24],panel,[right-.056,.062,.185]);
  const screen=box('LCD display',[.066,.038,.003],glass,[right-.056,.112,.190]);
  screen.rotation.x=-Math.PI/2;
  const knob=shape('Control dial',new THREE.CylinderGeometry(.008,.008,.009,18),slot,[right-.057,.117,.227]);
  knob.castShadow=false;
  for(const x of [left,right]) {
    const side = Math.sign(x);
    box('X/Y carriage side plate',[.005,.066,.073],frame,[x+side*.018,.221,.070]).rotation.x=Math.PI/4;
    for(const [dy,dz] of [[-.022,.027],[.024,.020],[.005,-.027]]) {
      const wheel=shape('V-guide wheel',new THREE.CylinderGeometry(.011,.011,.009,20),rubber,
        [x+side*.023,.221+dy,.070+dz]);
      wheel.rotation.z=Math.PI/2;
      const axle=shape('Wheel axle',new THREE.CylinderGeometry(.004,.004,.002,8),alloy,
        [x+side*.029,.221+dy,.070+dz]);
      axle.rotation.z=Math.PI/2;
    }
  }
  box('Toolhead body',[.053,.059,.061],panel,[-.05,.186,.099]).rotation.x=Math.PI/4;
  box('Toolhead fan grille',[.046,.046,.003],frame,[-.05,.193,.134]);
  for(let i=-3;i<=3;i++)box('Fan grille slot',[.030,.002,.001],slot,[-.05,.193+i*.004,.136]);
  const nozzle=shape('Nozzle',new THREE.CylinderGeometry(.004,.001,.008,12),mat(0xb0823f,.39,.5),[-.05,.151,.114]);
  nozzle.rotation.x=-Math.PI/4;
  const cable = new THREE.CatmullRomCurve3([[-.034,.231,.110],[.07,.267,.137],[.18,.253,.145],[.235,.179,.152]].map(v=>new THREE.Vector3(...v)));
  shape('Toolhead cable',new THREE.TubeGeometry(cable,20,.003,6,false),rubber,[0,0,0]);
  const fascia=PRINTER_PARTS.label(build,'Creality fascia','CREALITY',.132,.019,{color:'#dedee2',font:'800',px:64});
  fascia?.position.set(0,.037,front+.018);
  mount.userData.model='Creality CR-30';
  mount.userData.dimensions=CR30_DIMENSIONS_MM;
  return mount;
}
