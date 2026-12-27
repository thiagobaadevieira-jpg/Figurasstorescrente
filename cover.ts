import sharp from 'sharp';

export async function optimizeCover(source:Buffer) {
  return sharp(source,{limitInputPixels:40000000})
    .rotate()
    .resize({height:1000,withoutEnlargement:true})
    .webp({quality:80})
    .toBuffer({resolveWithObject:true});
}
