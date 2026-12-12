// 只在打包时需要 Node。最终页面自带图片、脚本和 WebAssembly。
const fs=require("node:fs"),path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8");
const worker=["vendor/sql-wasm-inline.js","js/lab-engine.js","src/worker.js"].map(read).join("\n;\n");
const css=read("src/style.css").replace("__OFFICE__",()=> "data:image/png;base64,"+fs.readFileSync(path.join(__dirname,"assets/office.png")).toString("base64"));
const html=read("src/lesson.html")
 .replace("/*STYLE*/",()=>css)
 .replace("__WORKER__",()=> Buffer.from(worker).toString("base64"))
 .replace("/*SCRIPT*/",()=> read("src/main.js").replaceAll(/<\/script/gi,"<\\/script"))
 .replace("</body>",()=>'<script type="text/plain" id="license">'+read("vendor/LICENSE-sql.js.txt")+"</script></body>");
fs.writeFileSync(path.join(__dirname,"index.html"),html);
console.log("已构建离线版 index.html，"+(Buffer.byteLength(html)/1024/1024).toFixed(2)+" MB");
