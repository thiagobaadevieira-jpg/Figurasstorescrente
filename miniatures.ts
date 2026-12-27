import sharp from 'sharp';

const clear={r:0,g:0,b:0,alpha:0};

export function miniPng(input:Buffer){
  return sharp(input).rotate().resize(128,128,{fit:'inside',withoutEnlargement:true}).png().toBuffer();
}

export async function mosaic(inputs:Buffer[]){
  if(!inputs.length||inputs.length>6)throw Error('Expected 1 to 6 thumbnails');
  const tiles=await Promise.all(inputs.map(async input=>{
    const png=await miniPng(input);
    const {width,height}=await sharp(png).metadata();
    return {input:png,x:Math.floor((144-width)/2),y:Math.floor((144-height)/2)};
  }));
  const layers=Array.from({length:6},(_,i)=>{
    const row=Math.floor(i/3);
    const shift=3%tiles.length===0?row:0;
    const tile=tiles[(i+shift)%tiles.length];
    return {input:tile.input,left:144*(i%3)+tile.x,top:144*row+tile.y};
  });
  return sharp({create:{width:432,height:288,channels:4,background:clear}})
    .composite(layers).webp({quality:82,alphaQuality:95}).toBuffer();
}
