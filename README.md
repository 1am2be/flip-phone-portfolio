# 00s Room · roomV1

翻盖手机作品集的 00s Room 交互版本快照，对应线上
`https://tianxin-flip-portfolio.app.workbuddy.host/`。

## 内容

- Three.js 三维 Y2K 房间，可小幅旋转、俯瞰与缩放
- 翻盖手机（作品集）、CRT 显示器（PIXEL ME + 合照墙）、
  Resume 线圈本（简历）、银色 CCD 相机（摄影）四个入口
- Y2K 来电加载页：资源预加载、首次点击不白屏、翻盖动画不卡顿
- PIXEL ME：当前使用 `PIXEL_ME_MODE=local` 的无外网依赖像素换装引擎，
  输出 192x240 透明 PNG；合照墙走 SQLite + 云数据库

## 运行

```sh
pip install -r room-whitebox/requirements.txt
cp .env.example .env   # 按需填写，本地引擎模式可留空
sh start.sh            # 单端口 HTTP 服务，PORT 由环境提供
```

## 密钥说明

本仓库**不包含任何 API Key 或访问令牌**。`.env` 已加入 `.gitignore`，
只保留无值的 `.env.example` 模板。生产环境的密钥由部署侧单独注入。

版本标记：`roomV1`（Git annotated tag）。
