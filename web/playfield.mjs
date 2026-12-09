export const clampScroll=value=>Math.round(Math.max(1,Math.min(40,Number(value)||20))*10)/10;
export const scrollTime=speed=>11485/clampScroll(speed);
// lazer compensates for HitPosition so changing the receptor does not change
// the actual scrolling velocity. Its default hit line is 402 / 480 high.
export const scrollPixels=(speed,height)=>height*(402/480)/(scrollTime(speed)/1000);
export function fieldWidth(keys,columnWidth,skinWidth,available){return Math.max(1,Math.min(Math.max(keys*columnWidth,skinWidth||0),available))}
export function migratePlayfield(settings){
 if(!Number.isFinite(settings.scrollSpeed))settings.scrollSpeed=clampScroll((Number(settings.scroll)||650)*11.485/(720*402/480));
 settings.scrollSpeed=clampScroll(settings.scrollSpeed);
 if((settings.version||0)<6&&(!settings.laneWidth||settings.laneWidth<100))settings.laneWidth=128;
 settings.laneWidth=Math.max(40,Math.min(180,Number(settings.laneWidth)||128));settings.version=6;return settings;
}

export function adaptiveFieldWidth(keys,columnWidth,skinWidth,available,mode='adaptive',stageHeight){available=Math.max(1,Number(available)||1);if(mode==='full')return available;if(mode==='fixed')return fieldWidth(keys,columnWidth,skinWidth,available);let target=keys*columnWidth*available/1024;if(available<600)target=Math.max(target,available*.94);let limit=available*(available<600?1:.9);if(Number.isFinite(stageHeight)&&stageHeight>0)limit=Math.min(limit,stageHeight*keys*.24);return Math.max(1,Math.min(Math.max(target,skinWidth||0),limit))}

// Native mania key textures use the 768px texture coordinate space while
// column widths use a 480px playfield. Apply the same horizontal zoom to Y
// when a trainer layout widens or shrinks those columns.
export function responsiveKeyRect(textureHeight,hd,columnX,columnWidth,stageHeight,nativeColumnWidth,up=false){let height=Math.max(0,textureHeight/Math.max(1,hd||1)*columnWidth/Math.max(1,nativeColumnWidth||30)*480/768);return{x:columnX,y:up?0:stageHeight-height,width:columnWidth,height}}
