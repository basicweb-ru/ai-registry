import { createServer } from "node:http";

const documents = new Map([
  ["/docs/install", { title: "Установка расширения GigaCode", text: "Установи зависимости расширения и открой команду /extensions в GigaCode." }],
  ["/docs/webmcp", { title: "Поиск документов через WebMCP", text: "Инструмент searchDocs ищет документы по части названия." }],
]);

function renderSearchPage(brokenButton) {
  return `<!doctype html>
<html lang="ru">
<meta charset="utf-8">
<link rel="icon" href="data:,">
<title>Демо WebMCP — справочник</title>
<h1>Справочник разработчика</h1>
<form id="search">
  <label for="query">Часть названия документа</label>
  <input id="query" type="search">
  <button type="${brokenButton ? "button" : "submit"}">Найти</button>
</form>
<output id="result" aria-label="Результаты поиска" aria-live="polite"></output>
<ul id="catalog">
  ${Array.from(documents, ([url, doc]) => `<li data-url="${url}">${doc.title}</li>`).join("\n  ")}
</ul>
<p id="status"></p>
<script>
  function findDocuments(query) {
    return Array.from(document.querySelectorAll("#catalog li"))
      .filter(item => item.textContent.toLowerCase().includes(query.toLowerCase()));
  }
  document.querySelector("#search").addEventListener("submit", event => {
    event.preventDefault();
    const matches = findDocuments(document.querySelector("#query").value);
    const result = document.querySelector("#result");
    result.replaceChildren();
    for (const item of matches) {
      const link = document.createElement("a");
      link.href = item.dataset.url;
      link.textContent = item.textContent;
      if (result.childNodes.length) result.append("; ");
      result.append(link);
    }
    if (!matches.length) result.textContent = "Ничего не найдено";
  });
  const context = document.modelContext ?? navigator.modelContext;
  const statusLine = document.querySelector("#status");
  if (context?.registerTool) {
    context.registerTool({
      name: "searchDocs",
      description: "Найти заголовки в справочнике по части названия",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "Часть названия" } },
        required: ["query"]
      },
      execute({ query }) {
        const titles = findDocuments(query).map(item => item.textContent);
        return { content: [{ type: "text", text: JSON.stringify(titles) }] };
      }
    });
    statusLine.textContent = "Инструмент searchDocs зарегистрирован.";
  } else {
    statusLine.textContent = "В этом браузере WebMCP недоступен.";
  }
</script>
</html>`;
}

function renderDetail({ title, text }) {
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><link rel="icon" href="data:,">
<title>${title}</title><main><h1>${title}</h1><p>${text}</p></main></html>`;
}

createServer((request, response) => {
  const pathname = request.url.split("?")[0];
  if (pathname === "/flow/protected") {
    response.writeHead(302, { Location: "/flow/login" }).end();
    return;
  }
  let page;
  if (pathname === "/" || pathname === "/flow/broken") {
    page = renderSearchPage(pathname === "/flow/broken");
  } else if (pathname === "/flow/login") {
    page = renderDetail({ title: "Требуется вход", text: "Для доступа к справочнику нужна тестовая учётная запись." });
  } else if (documents.has(pathname)) {
    page = renderDetail(documents.get(pathname));
  } else {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(page);
}).listen(4173, "127.0.0.1", () => {
  console.log("Демо WebMCP: http://127.0.0.1:4173/");
});
