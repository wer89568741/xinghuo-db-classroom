# 离线 SQL 引擎

本目录采用 [sql.js 1.17.0 官方 npm 发布包](https://registry.npmjs.org/sql.js/-/sql.js-1.17.0.tgz) 内的 `dist/sql-wasm-inline.js` 原文件。运行时查询 `sqlite_version()` 返回 3.54.1。原包的 MIT 许可声明见 [LICENSE-sql.js.txt](LICENSE-sql.js.txt)。

此构建将 WebAssembly 内嵌在 JavaScript 文件中，运行时无须另行请求 .wasm、依赖 CDN 或安装数据库。使用支持 WebAssembly 的现代浏览器。按顺序加载 `vendor/sql-wasm-inline.js` 和 `js/lab-engine.js`，即可调用 `await createLabEngine()`。Node.js 测试通过 `node tests/engine.cjs` 运行。

发布包按 npm 元数据的 SHA-512 核对，文件按 SHA-256 记录。

| 项目 | 校验值 |
| --- | --- |
| npm 发布包 integrity | `sha512-HNdo5+2eSTEm7iLcfXUd2mjZX3Oe+5mJ0uDgIpirS7gSLHhZIw9kWDWxNcDVeFGEIBxJlkgo525g0CZJoH8GgA==` |
| sql-wasm-inline.js | `b2e4d04078fbf750e1d8d4b5b1a6e8e704aa770b88ff2a9a424838ba4ae95259` |
