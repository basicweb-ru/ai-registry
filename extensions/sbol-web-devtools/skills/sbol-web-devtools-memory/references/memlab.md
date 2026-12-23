# Резервный анализ через Memlab

Использовать Memlab только когда bundled MCP analysis tools не могут ответить на
вопрос и внешний локальный анализ входит в scope. Не загружать пакет без ведома
пользователя и не заменять закреплённый Chrome DevTools MCP runtime плагина.
Предпочитать закреплённую в проекте команду Memlab или уже установленный `memlab`;
перед установкой запросить разрешение.

Никогда не выводить, не искать и не загружать raw JSON файла `.heapsnapshot` в
контекст модели. Memlab разбирает файлы локально, но сами файлы и его отчёты всё
равно могут содержать чувствительные строки и retaining paths.

## Подготовка корректного triplet

Использовать три snapshots, сделанных в одной версии браузера и одинаковой среде:

1. `baseline`: стабильное состояние A до подозрительного действия.
2. `target`: состояние B после подозрительного действия.
3. `final`: состояние A после явного освобождения или обратного действия.

Memlab считает кандидатами объекты, выделенные между baseline и target и оставшиеся
в final. Snapshot final, сделанный до завершения cleanup, или состояние final, не
эквивалентное baseline по lifecycle, дают вводящие в заблуждение результаты.

## Запуск установленного инструмента

Сначала проверить доступный CLI:

```bash
memlab help
memlab find-leaks -h
```

Проанализировать явно заданный triplet:

```bash
memlab find-leaks \
  --baseline /absolute/path/baseline.heapsnapshot \
  --target /absolute/path/target.heapsnapshot \
  --final /absolute/path/final.heapsnapshot
```

Для интерактивного исследования одного snapshot использовать команды,
предоставляемые установленной версией, обычно:

```bash
memlab heap --snapshot /absolute/path/final.heapsnapshot
memlab view-heap --snapshot /absolute/path/final.heapsnapshot
```

Не использовать `memlab analyze snapshot`: `analyze` ожидает имя analysis plugin,
а не общий subcommand `snapshot`. Проверить специфичные для версии options plugin
через `memlab analyze -h`.

## Интерпретация результата

Считать вывод Memlab evidence для кандидатов. Его стандартные detectors в основном
ориентированы на detached DOM и unmounted framework nodes и могут пропускать другие
классы утечек. До подтверждения утечки исследовать репрезентативные retainer traces,
определить владельца в приложении и исключить намеренные caches.

Зафиксировать версию Memlab, точную команду, input paths, lifecycle и filters.
Указать, относится ли retained size к отдельному узлу или агрегированному trace
cluster. После очистки повторить анализ того же triplet и убедиться, что cluster
кандидатов исчез или вышел на стабильную границу.

Если Memlab недоступен или не может обработать артефакты, вернуть частичный отчёт.
Не переходить к сравнению через `JSON.parse` всего файла: оно может исчерпать
память и не позволяет установить причинность по именам классов и shallow-size
deltas.
