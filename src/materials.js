// Source scans and sky are CC0 from Poly Haven.
import asphalt from './assets/asphalt_02_Diffuse.jpg'
import rock from './assets/rock_face_03_Diffuse.jpg'
import normals from './assets/rock_face_03_nor_gl.jpg'
import dry from './assets/withered_grass_Diffuse.jpg'
import aerial from './assets/aerial_grass_rock_Diffuse.jpg'
import sky from './assets/evening_road_01_puresky.jpg'

function sheet(w, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })
}
export async function images(mobile = false) {
  const files = await Promise.all(
    [asphalt, rock, normals, dry, aerial, sky].map(async (src) => {
      const im = new Image()
      im.src = src
      await im.decode()
      return im
    }),
  )
  const panorama = files.pop()
  const tiles = files
  if (mobile) {
    for (let i = 0; i < tiles.length; i++) {
      const g = sheet(512)
      g.drawImage(tiles[i], 0, 0, 512, 512)
      tiles[i] = g.canvas
    }
  }
  return { panorama, tiles }
}
export function gpuImages(d, { panorama, tiles }) {
  function texture(list, levels) {
    const { width, height } = list[0]
    let tex = d.createTexture({
      size: [width, height, list.length],
      format: 'rgba8unorm',
      mipLevelCount: levels,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
    list.forEach((image, z) => {
      let prev = image
      for (let mip = 0; mip < levels; mip++) {
        const w = width >> mip,
          h = height >> mip,
          g = sheet(w, h)
        g.drawImage(prev, 0, 0, w, h)
        const bytes = g.getImageData(0, 0, w, h).data
        d.queue.writeTexture(
          { texture: tex, origin: [0, 0, z], mipLevel: mip },
          bytes,
          { bytesPerRow: w * 4 },
          [w, h],
        )
        prev = g.canvas
      }
    })
    return tex.createView()
  }
  return [
    texture(tiles, 1 + Math.log2(tiles[0].width)),
    d.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
      addressModeU: 'repeat',
      addressModeV: 'repeat',
    }),
    texture([panorama], 1),
  ]
}
export function glImages(gl, { panorama, tiles }, programs) {
  gl.activeTexture(gl.TEXTURE1)
  const array = gl.TEXTURE_2D_ARRAY
  gl.bindTexture(array, gl.createTexture())
  const size = tiles[0].width
  gl.texStorage3D(array, 1 + Math.log2(size), gl.RGBA8, size, size, tiles.length)
  tiles.forEach((img, i) =>
    gl.texSubImage3D(array, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, img),
  )
  gl.generateMipmap(array)
  gl.texParameteri(array, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, panorama)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  for (let p of programs) {
    gl.useProgram(p)
    gl.uniform1i(gl.getUniformLocation(p, 'tiles'), 1)
    gl.uniform1i(gl.getUniformLocation(p, 'skyMap'), 2)
  }
  gl.activeTexture(gl.TEXTURE0)
}
