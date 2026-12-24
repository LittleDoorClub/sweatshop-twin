import {OrthographicCamera, PerspectiveCamera, Vector3} from 'three';

export const titanCameraAngles = Object.freeze({
  oblique: {label:'Front oblique', eye:[.32,.58,.81], aim:[0,.194,.02]},
  high: {label:'High front', eye:[0,.97,.59], aim:[0,.216,.01]}
});

// The legacy rehearsal expressed its estimated mounts in printer-local metres.
export function createTitanCamera(printer,canvas){
  const camera=new PerspectiveCamera(47,16/9,.045,10);
  const plateView=new OrthographicCamera(-.2,.2,.2,-.2,.008,.078);
  const bed=printer.owner.getObjectByName('Moving Y carriage');
  const aim=new Vector3();
  const top=new Vector3();
  let currentAspect;
  let current=null;
  return {
    view(angle,inspect){
      const mount=printer.machine.model==='Giga'
        ? (angle==='high'?{eye:[0,1.54,1.38],aim:[0,.71,0]}:{eye:[.22,1.01,1.61],aim:[0,.76,0]})
        : titanCameraAngles[angle];
      if(!mount)return undefined;
      const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      if(!(aspect>0))return undefined;
      if(current?.angle!==angle||current.inspect!==inspect||currentAspect!==aspect){
        currentAspect=aspect;
        if(inspect&&bed){
          // Look straight down just above the finished plate. The near clip
          // excludes the gantry without disturbing the final replay pose.
          const halfHeight=.184;
          const halfWidth=halfHeight*aspect;
          plateView.left=-halfWidth;
          plateView.right=halfWidth;
          plateView.top=halfHeight;
          plateView.bottom=-halfHeight;
          plateView.position.copy(bed.localToWorld(top.set(0,.024,0)));
          bed.localToWorld(aim.set(0,0,0));
          plateView.up.set(0,0,-1).transformDirection(bed.matrixWorld);
          plateView.lookAt(aim);
          plateView.updateProjectionMatrix();
          current={angle,inspect:true,position:plateView.position.toArray(),target:aim.toArray(),zoom:plateView.zoom};
          return plateView;
        }
        camera.position.copy(printer.owner.localToWorld(camera.position.fromArray(mount.eye)));
        printer.owner.localToWorld(aim.fromArray(mount.aim));
        camera.lookAt(aim);
        // Keep both sides visible in the taller Quick Simulation viewport.
        camera.fov=2*Math.atan(Math.tan((printer.machine.model==='Giga'?72:47)*Math.PI/360)*Math.max(1,1.1/aspect))*180/Math.PI;
        camera.aspect=aspect;
        camera.updateProjectionMatrix();
        current={angle,inspect,position:camera.position.toArray(),target:aim.toArray(),fov:camera.fov,zoom:camera.zoom};
      }
      return current.inspect&&bed?plateView:camera;
    },
    status:()=>current
  };
}
