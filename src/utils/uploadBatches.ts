export function* uploadBatches<T extends {file:File}>(items: T[]) {
  let batch:T[] = []
  let bytes=0
  const local = ['localhost','127.0.0.1'].includes(location.hostname)
  const limit = local ? 8*1024*1024 : 4000000
  for (const item of items) {
    if (item.file.size > limit) throw new Error(item.file.name+' excede '+(local ? '8' : '4')+' MB por arquivo.')
    if (batch.length >= 5 || bytes + item.file.size > limit) {
      yield batch
      batch=[]
      bytes=0
    }
    batch.push(item)
    bytes+=item.file.size
  }
  if (batch.length) yield batch
}
