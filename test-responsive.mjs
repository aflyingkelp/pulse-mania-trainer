import assert from 'node:assert/strict';
import {adaptiveFieldWidth,responsiveKeyRect} from './web/playfield.mjs';
import {responsiveHUD,boundedHUDPoint,fitHUDScale} from './web/hud.mjs';
import {legacyKeyRect} from './web/skin-core.mjs';

// Preserve osu's native 480-column / 768-texture sizing when there is no zoom.
let naturalWidth=70*600/480;
assert.deepEqual(responsiveKeyRect(187,1,0,naturalWidth,600,70),legacyKeyRect(187,1,0,naturalWidth,600));
let normal=responsiveKeyRect(187,1,0,100,600,70),wide=responsiveKeyRect(187,1,0,200,600,70);
assert.equal(wide.height,normal.height*2);
assert.equal(responsiveKeyRect(374,2,0,100,600,70).height,normal.height);
assert.equal(responsiveKeyRect(187,1,0,100,600,70,true).y,0);
// Kezzie's circular artwork spans ~109 of its 187 texture rows. Its source
// accounts for the coordinate spaces; raw image aspect scaling would stretch it.
assert.ok(Math.abs(normal.height*109/187/normal.width-1)<.04);
console.log('PASS resized legacy receptors retain native geometry, @2x parity and upscroll alignment');

for(let [width,height] of [[280,460],[360,600],[740,227],[1024,620],[1920,900],[3440,1100]])for(let keys of[4,6,7,10]){
 let field=adaptiveFieldWidth(keys,128,1000,width,'adaptive',height);
 assert.ok(field<=width&&field>0);
 assert.ok(field/keys<=height*.24+1e-8);
 let hud=responsiveHUD(width,height,field);
 assert.ok(hud.scale>=.8&&hud.scale<=1);
 if(hud.compact){assert.ok((hud.positions.health[1]-hud.positions.score[1])/100*height>=30);assert.ok(hud.positions.combo[0]>hud.positions.accuracy[0]);}
 else{assert.ok(hud.positions.score[0]<25);assert.ok(hud.positions.timing[0]>75);}
}
assert.equal(adaptiveFieldWidth(4,128,0,740,'full',227),740);
assert.equal(adaptiveFieldWidth(4,128,0,740,'fixed',227),512);
console.log('PASS adaptive field sizing respects both width and height while explicit width modes remain available');

for(let [width,height] of [[1,1],[100,80],[360,600],[1280,720]]){
 let scale=fitHUDScale(2,width,height,330,100);assert.ok(scale>0&&scale<=2);
 let point=boundedHUDPoint(0,100,width,height,330,100,scale);
 assert.ok(point.x>=0&&point.x<=width&&point.y>=0&&point.y<=height);
}
console.log('PASS HUD widgets stay bounded and tiny resize transients never create negative transforms');
