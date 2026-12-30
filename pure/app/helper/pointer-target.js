'use strict';
// Hit coordinates are relative to the content window. The renderer sends the
// same rectangle it uses for mousemove, including offsets at mixed-DPI seams.
function ignorePointer(bounds,point,hit,dragging,ignoring,offBodyMs) {
  if(dragging)return false;
  const x=point.x-bounds.x,y=point.y-bounds.y;
  if(!hit||x<0||x>=bounds.width||y<0||y>=bounds.height)return true;
  if(x>=hit.x&&x<=hit.x+hit.w&&y>=hit.y&&y<=hit.y+hit.h)return false;
  return ignoring||offBodyMs>=400;
}
module.exports={ignorePointer};
