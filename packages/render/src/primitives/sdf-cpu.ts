/** The atlas stays in unpremultiplied RGBA bytes; its four channels hold independent glyphs. */
interface AtlasImage {
  data: Uint8Array;
  width: number;
  height: number;
}
interface AtlasCanvas {
  width: number;
  height: number;
  __holochartSdfImage?: AtlasImage;
}
interface SdfGenerator {
  javascript: {
    generate(
      width: number,
      height: number,
      path: string,
      box: readonly number[],
      distance: number,
      exponent?: number,
    ): Uint8Array;
  };
}

/** Self-contained: the build embeds this function inside Troika's serializable SDF factory. */
export function cpuSdfAtlas(generator: SdfGenerator) {
  const image = (canvas: AtlasCanvas): AtlasImage =>
    (canvas.__holochartSdfImage ??= {
      data: new Uint8Array(canvas.width * canvas.height * 4),
      width: canvas.width,
      height: canvas.height,
    });
  const renderImageData = (
    canvas: AtlasCanvas,
    data: Uint8Array,
    x: number,
    y: number,
    width: number,
    height: number,
    channels = 15,
  ): void => {
    const atlas = image(canvas);
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const ax = x + col,
          ay = y + row;
        if (ax < 0 || ay < 0 || ax >= atlas.width || ay >= atlas.height) continue;
        const to = (ay * atlas.width + ax) * 4;
        const from = (row * width + col) * 4;
        for (let channel = 0; channel < 4; channel++)
          if (channels & (8 >> channel)) atlas.data[to + channel] = data[from + channel]!;
      }
    }
  };
  return {
    javascript: generator.javascript,
    webgl: {
      isSupported(canvas: AtlasCanvas): boolean {
        image(canvas);
        return true;
      },
      generateIntoCanvas(
        width: number,
        height: number,
        path: string,
        box: readonly number[],
        distance: number,
        exponent: number,
        canvas: AtlasCanvas,
        x = 0,
        y = 0,
        channel = 0,
      ): void {
        const sdf = generator.javascript.generate(width, height, path, box, distance, exponent);
        const rgba = new Uint8Array(sdf.length * 4);
        for (let i = 0; i < sdf.length; i++) rgba[i * 4 + channel] = sdf[i]!;
        renderImageData(canvas, rgba, x, y, width, height, 8 >> channel);
      },
    },
    webglUtils: {
      renderImageData,
      resizeWebGLCanvasWithoutClearing(canvas: AtlasCanvas, width: number, height: number): void {
        const atlas = image(canvas);
        const data = new Uint8Array(width * height * 4);
        for (let row = 0; row < Math.min(atlas.height, height); row++)
          data.set(
            atlas.data.subarray(
              row * atlas.width * 4,
              (row * atlas.width + Math.min(atlas.width, width)) * 4,
            ),
            row * width * 4,
          );
        atlas.data = data;
        atlas.width = canvas.width = width;
        atlas.height = canvas.height = height;
      },
    },
  };
}
