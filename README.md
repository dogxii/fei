# 飞 · Fly

[下载单文件 / Download fei.html](https://github.com/dogxii/fei/releases/latest/download/fei.html) · [原版 / Full game](https://www.ohmygame.ai/g/fly) · [Dogxi](https://dogxi.me/)

选一只银鸥、游隼或黑鸢，从雪岭、城市或湖区出发。掠过水面，跟着鸟群穿过楼间，在雪地上留下脚印。

Fly as a gull, falcon or kite. Skim the lake, bank through the city, or land in the snow and leave a trail of footprints.

## 运行 · Run

用支持 WebGL 2 的浏览器直接打开下载的 `fei.html`。源码版使用原生 ES 模块，可部署到静态网站，或在仓库根目录运行以下命令后打开 [localhost](http://127.0.0.1:8000/)。

Open the downloaded `fei.html` in a WebGL 2 browser. To run the source, serve this directory over HTTP. No install or build step is needed.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## 操作 · Controls

| 操作 / Action | 默认按键 / Keys |
| --- | --- |
| 转向 / Steer | A / D |
| 俯冲、着陆 / Dive or land | W |
| 起飞、爬升 / Take off or climb | S |
| 振翅 / Flap | Space |
| 加速 / Boost | Shift |
| 翻滚 / Roll | Q / E |
| 视角 / View | V |
| 暂停 / Pause | Esc |

触屏拖动转向和升降，长按悬停，双指按住加速，双指轻点暂停。

Drag to steer and change altitude. Hold still to hover. Hold two fingers to boost or tap with two to pause.

## 授权 · License

[MIT](LICENSE) © 2026 Dogxi · [Three.js r169](src/lib/LICENSE.three)

开源版用代码绘制贴图，运行时静音。原版美术、音频、头像和宣传素材不包含在仓库内，相关权利由各自权利人保留。

This edition draws its own textures and runs silently. Original artwork, audio, the avatar and promotional media are excluded from this repository and its code license. Their owners retain all rights.
