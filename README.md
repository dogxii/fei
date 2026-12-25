# 飞

[在线试玩](https://www.ohmygame.ai/g/fly) · [下载单文件](https://github.com/dogxii/fei/releases/latest/download/fei.html) · [English](README.en.md) · [Dogxi](https://dogxi.me/)

选黑鸢，从雪岭起飞。松开按键，听风声在杉林间渐渐变轻。

飞出山口，远处就是城市。

![晨光照亮雪峰，黑鸢张开双翼，沿着杉林之间的山谷滑向远处的城市](docs/ridge.jpg)

《飞》是一款用 Three.js 做的 3D 鸟类飞行模拟游戏。你可以化身银鸥、游隼或黑鸢，穿过楼群，跟着列车掠过草地，或在雪地落脚。时间和天气会自然变化，也可以在设置里把天色留在喜欢的那一刻。

## 在本地玩

下载 [fei.html](https://github.com/dogxii/fei/releases/latest/download/fei.html)，用支持 WebGL 2 的浏览器打开，就能离线飞行。

想改代码，在仓库根目录运行下面的命令，再打开 [127.0.0.1:8000](http://127.0.0.1:8000/)。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

原版贴图、题字、音效、头像和 Three.js 都在仓库里。无需构建，改完刷新页面即可。

## 操作

| 动作 | 键盘与鼠标 | 触屏 |
| --- | --- | --- |
| 转向 | A / D | 左右拖动 |
| 俯冲、着陆 | 按住 W | 下滑并保持 |
| 起飞、爬升 | S | 上滑 |
| 振翅 | 空格 | 轻点 |
| 加速 | 按住 Shift | 双指按住 |
| 高空翻滚 | Q / E，按住连转 | 同向横划两次 |
| 环顾 | 按住右键拖动 | 长按悬停后拖动 |
| 切换视角 | V | 暂停后切换 |
| 暂停 | Esc 或 P | 双指轻点 |

落地后松开 W，再按 W 就能走路。触屏上松手后再下滑。接上标准手柄后，设置里会显示对应按键。

| 黄昏穿城 | 雪地足迹 |
| --- | --- |
| ![银鸥穿过亮起灯的楼群，前方是悬索桥](docs/city.jpg) | ![黑鸢收起翅膀，在雪地上留下一串爪印](docs/tracks.jpg) |

## 从哪里读起

- [游戏入口](src/main.js) 连接输入、模拟与渲染。[飞行](src/entities/flight.js) 和 [振翅](src/entities/stroke.js) 决定鸟怎么动。
- [翼尖接触](src/entities/wingContact.js) 检测两侧最外层的飞羽有没有碰到水面。[水面](src/entities/waterline.js) 记录鸟飞走后留下的涟漪。
- [环境感知](src/entities/ambience.js) 计算树冠、车辆和桥面的距离。[声音](src/systems/audio.js) 用这些数据调整风声、树叶和车流。

## 许可

[MIT](LICENSE) © [Dogxi](https://dogxi.me/) · [素材说明](docs/assets.md) · [Three.js 许可](src/lib/LICENSE.three)
