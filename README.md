# OpenCode Go 额度（Codex++ 拓展）

在 Codex 桌面端侧栏左下角显示 OpenCode Go 套餐的 5 小时 / 周 / 月三个窗口剩余额度、重置倒计时与预计可用日期，外观跟随 Codex 原生主题，支持深色/浅色。

## 功能

- 三行进度条：标签、剩余百分比、进度条、短重置倒计时（`5h` / `3d16h` / `14d20h`）同行展示，悬停查看完整重置日期
- 按剩余额度着色：>50% 绿色、20–50% 琥珀、≤20% 红色；进度条长度与剩余百分比同源
- 底部 `预计可用至 X月X日` 与 `详情`（卡片内切换视图，左上角 `← 返回`）
- 点 `⌄` 可收起为单行胶囊 `● OpenCode GO 月剩余 53%`，状态会被记住
- 60 秒自动刷新，支持手动刷新；密钥只在本机常驻后台读取，不进入页面脚本

## 密钥来源

按顺序自动查找，也可在拓展设置里手动填写 `apiKey`：

1. 环境变量 `OPENCODE_GO_API_KEY`
2. Codex++ `settings.json` 的 `relayApiKey`（`CODEXPP_STATE_DIR`、`~/.codex-session-delete`、`%LOCALAPPDATA%\Codex++`、`%APPDATA%\Codex++`）
3. `~/.codex/config.toml` 的 `experimental_bearer_token`
4. `~/.local/share/opencode/auth.json` 或 `%LOCALAPPDATA%\share\opencode\auth.json` 的 `opencode-go.key`

额度数据来自官方接口 `GET https://opencode.ai/inference/go/v1/usage`，仅在宿主后台以 Bearer 方式调用，密钥不会发送给其他域名。

## 安装

在 Codex++ 管理器「拓展 → 添加」中搜索 `opencode-go-quota`，或填入 `github:Xuan88888/opencode-go-quota`；安装后热重载即可生效。

## 许可

MIT
