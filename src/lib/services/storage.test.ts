import sharp from 'sharp'
import { expect, it } from 'vitest'
import { optimizeImage } from './storage'

it('rebuilds an animated GIF, keeping the animation and dropping what was hidden in it', async () => {
  const frame = (background: string) => sharp({ create: { width: 20, height: 20, channels: 3, background } }).png().toBuffer()
  const gif = await sharp([await frame('red'), await frame('blue')], { join: { animated: true } }).gif().toBuffer()
  const upload = Buffer.concat([gif, Buffer.from('<script>hidden()</script>')])

  const { data, contentType, ext } = await optimizeImage(upload, 'image/gif')
  expect({ contentType, ext }).toEqual({ contentType: 'image/gif', ext: '.gif' })
  expect(data.includes('hidden()')).toBe(false)
  expect(await sharp(data, { animated: true }).metadata()).toMatchObject({ format: 'gif', pages: 2, width: 20 })
})

it('refuses a file that only starts like a GIF', async () => {
  await expect(optimizeImage(Buffer.from('GIF89a<script>x</script>'), 'image/gif')).rejects.toThrow()
})
