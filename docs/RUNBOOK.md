# 运行手册

这份文档说明如何运行、验证和调试当前 MVP。

## 运行要求

MVP 目标运行环境是 Node 24，因为它使用：

- `node:sqlite`
- `--experimental-strip-types`

不需要外部数据库。

## 环境变量

`REPORECALL_PORT`

Daemon 端口。默认 `4310`。

`REPORECALL_DB_PATH`

SQLite 文件路径。默认 `./data/reporecall.db`。

`REPORECALL_URL`

Hook scripts 使用的 daemon URL。默认 `http://127.0.0.1:4310`。

## 启动 Daemon

在 `reporecall-engine` 目录中运行：

```bash
npm run dev
```

等价的直接命令：

```bash
node --experimental-strip-types src/index.ts
```

如果端口 `4310` 已被占用：

```bash
REPORECALL_PORT=4313 npm run dev
```

Dashboard 地址：

```text
http://127.0.0.1:4310/
```

如果修改了端口，请使用对应端口。

## 验证 Health

```bash
curl http://127.0.0.1:4310/healthz
```

预期响应：

```json
{"status":"ok","service":"reporecall-engine"}
```

## 导入仓库

```bash
curl -X POST http://127.0.0.1:4310/api/repos/import \
  -H 'Content-Type: application/json' \
  -d '{"rootPath":"/absolute/path/to/repo","alias":"Demo Repo"}'
```

响应中会包含 `repoId`。后续 session 和 memory calls 都使用这个 ID。

## 创建 Session

```bash
curl -X POST http://127.0.0.1:4310/api/sessions/start \
  -H 'Content-Type: application/json' \
  -d '{"repoId":"repo_x","agentName":"codex","taskTitle":"Trace auth bug"}'
```

响应中会包含 `sessionId`。

## 添加 Observation

```bash
curl -X POST http://127.0.0.1:4310/api/observe \
  -H 'Content-Type: application/json' \
  -d '{
    "repoId":"repo_x",
    "sessionId":"ses_x",
    "eventType":"post_tool_use",
    "title":"Read auth middleware",
    "content":"Investigated src/auth.ts",
    "metadata":{"files":["src/auth.ts"]}
  }'
```

## 结束 Session

```bash
curl -X POST http://127.0.0.1:4310/api/sessions/end \
  -H 'Content-Type: application/json' \
  -d '{
    "repoId":"repo_x",
    "sessionId":"ses_x",
    "finalOutcome":"Use one token validation path"
  }'
```

这会创建 episode、semantic fact、procedural pattern，并更新 wiki。

## 检查结果

Repo overview：

```bash
curl http://127.0.0.1:4310/api/repos/repo_x/overview
```

Timeline：

```bash
curl http://127.0.0.1:4310/api/repos/repo_x/timeline
```

Wiki：

```bash
curl http://127.0.0.1:4310/api/repos/repo_x/wiki
```

Replay：

```bash
curl http://127.0.0.1:4310/api/sessions/ses_x/replay
```

## 运行测试

```bash
npm test
```

当前测试覆盖：

- repo import
- session start
- observation append
- session compaction
- overview 和 wiki creation
- invalid repo/session errors

## Build Check

```bash
npm run build
```

当前 build script 使用 Node 的 source check mode，不会生成 `dist` 目录。

## 常见问题

端口已被占用：

使用不同的 `REPORECALL_PORT`。

SQLite experimental warning：

这是 Node 24 下的预期行为。MVP 使用 `node:sqlite`。

Repo import 提示 path is not readable：

使用 absolute path，并确认 daemon process 有读取权限。

除了 stack 以外没有更多 semantic facts：

当前 scanner 是启发式的。它只检测少量明显文件和 patterns。
