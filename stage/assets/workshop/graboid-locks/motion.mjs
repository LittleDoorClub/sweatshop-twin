// Nominal motion in the unchanged GLB coordinate system. The backing peg is
// centered at CAD (0, 5 mm); the rear carrier rotates around the frame center.
export const length = 20;
const clamp = value => Math.max(0, Math.min(1, value));
const tween = (time, start, end) => {
  const value = clamp((time-start)/(end-start));
  return value*value*(3-2*value);
};

export function lockPose(time) {
  if (time < 2) return {segment:'start',explode:1-tween(time,0,2),frame:false,carrierDepth:0,carrierAngle:0,feltDepth:.056,sculptureDepth:.109,sculptureAngle:-30};
  if (time < 5.3) return {segment:'felt',explode:0,frame:false,carrierDepth:0,carrierAngle:0,
    feltDepth:.056*(1-tween(time,2,5.1)),sculptureDepth:.109,sculptureAngle:-30};
  if (time < 8.5) return {segment:'align',explode:0,frame:false,carrierDepth:0,carrierAngle:0,
    feltDepth:0,sculptureDepth:.109*(1-tween(time,5.3,8.5)),sculptureAngle:-30};
  if (time < 12) return {segment:'sculpture',explode:0,frame:false,carrierDepth:0,carrierAngle:0,
    feltDepth:0,sculptureDepth:0,sculptureAngle:-30*(1-tween(time,8.5,11.3))};
  if (time < 15.2) return {segment:'seat',explode:0,frame:true,carrierDepth:-.081*(1-tween(time,12,15.2)),
    carrierAngle:-7,feltDepth:0,sculptureDepth:0,sculptureAngle:0};
  return {segment:time>=18.65?'done':'carrier',explode:0,frame:true,carrierDepth:0,
    carrierAngle:-7*(1-tween(time,15.2,18.4)),feltDepth:0,sculptureDepth:0,sculptureAngle:0};
}
