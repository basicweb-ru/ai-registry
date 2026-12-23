# Признаки распространённых утечек

Использовать этот справочник только после того, как сравнение snapshots и retaining
path укажут на конкретного владельца. Совпадение имени класса — это зацепка, а не
диагноз. Для каждого паттерна связать удерживаемый узел с создавшим его действием и
повторить тот же lifecycle после предлагаемой очистки.

## Обработчики событий и подписки

Искать долгоживущий `Window`, `Document`, event target, emitter, store, observer
или subscription, который удерживает callback, а его closure — подозрительный
объект. Подтвердить, что lifecycle предполагает отмену этой подписки.

Рекомендовать симметричную очистку с тем же идентификатором listener и совместимыми
options, unsubscribe handle, вызовом `disconnect()` у observer или scoped
`AbortController`. Не предлагать просто добавить `removeEventListener`, если
обработчик был зарегистрирован анонимной функцией, которую невозможно сопоставить.

## Detached DOM и деревья фреймворков

Подтвердить, что узел отсутствует в живом document, должен был освободиться и
остаётся достижимым через код приложения. Detached DOM может быть намеренным cache,
transition buffer, virtualized list или артефактом development mode.

Проследить путь через wrappers, event listeners, component instances, framework
fibers, registries и cached collections. Рекомендовать очистить владеющую ссылку
или исправить teardown компонента, затем проверить, что то же семейство узлов
больше не накапливается в циклах A → B → A.

## Замыкания, таймеры, задачи и незавершённая работа

Искать closure context, который удерживает большое состояние через активный timer,
animation frame, queued task, unresolved promise, worker или callback registry.
Само closure не является доказательством: нужно определить долгоживущий scheduler
или owner, который сохраняет его достижимым.

Рекомендовать отменить scheduled work, завершить или прервать requests, удалить
callback из registries либо сузить набор захваченных переменных. Считать promises,
которые со временем завершаются, delayed cleanup, пока повторные циклы не покажут
устойчивое накопление.

## Неограниченные коллекции и caches

Искать `Array`, `Map`, `Set`, object dictionaries, memoization tables, histories
или application stores, число записей в которых растёт вместе со сценарием и не
стабилизируется. Определить, ограничен ли рост документированной capacity или
eviction policy.

Рекомендовать явную capacity и eviction, lifecycle cleanup или weak collections,
только если weak-key semantics соответствует модели владения. `WeakMap` и `WeakSet`
не делают strongly referenced values доступными для сборки, пока их keys остаются
живыми.

## Глобальные объекты, registries и инструменты разработки

Искать пути через `Window`, module singletons, debug registries, analytics queues,
error buffers, hot-reload state или test harnesses. Воспроизвести проблему в
целевом production/development mode до вывода о влиянии на приложение.

Рекомендовать удалить случайную регистрацию или ограничить сохраняемую history.
Не классифицировать намеренный singleton как утечку, если его содержимое не растёт
дольше предусмотренного срока жизни.

## Большие или повторяющиеся строки

Рост строк может происходить из logs, serialized payloads, source maps, caches,
DOM text или повторяющихся error data. Использовать
`get_heapsnapshot_duplicate_strings` только при существенном росте строк.
Ранжировать группы по возвращённым totals, затем исследовать retaining paths для
репрезентативных node IDs.

Retained graphs разных строк могут пересекаться, а truncated values могут
объединять разные полные строки по одному отображаемому prefix. Не суммировать
retained sizes групп как независимое влияние и не раскрывать чувствительные
значения строк в отчёте. Предпочитать исправление удерживающего container или
паттерна генерации, а не интернирование произвольных пользовательских данных.
