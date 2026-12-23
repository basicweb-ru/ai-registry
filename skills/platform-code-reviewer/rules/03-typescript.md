# Типизация (TypeScript)

**Назначение:** Обеспечение стопроцентной типобезопасности (Type Safety), предотвращение рантайм-ошибок (runtime crashes) во внешних прикладных проектах и оптимизация сборки приложения платформы.
**Загружается:** Если есть изменения в файлах с расширением `.ts` или `.tsx`.

---

## 1. Запрет `any` и правила работы с динамическими данными

Использование `any` полностью отключает проверку типов компилятором, перекладывая риски падения приложения на рантайм. 

*   🔴 **Запрещено:** Использовать `any` для аргументов функций, пропсов, стейта или ответов API. Исключений нет.
*   🟢 **Рекомендовано:** Если структура данных изначально неизвестна, использовать тип `unknown`. 
*   🟢 **Рекомендовано:** Для работы с переменной типа `unknown` использовать явные сужения типа через кастомные функции-валидаторы (**Type Guards**) с оператором `is` или платформенные утилиты валидации схем (например, Zod-подобные парсеры).

```tsx
// 🔴 Как НЕ надо
const processUserData = (data: any) => {
  console.log(data.profile.name); // Потенциальный crash, если profile равен undefined
};

// 🟢 Как НАДО (Использование Type Guard)
interface UserPayload {
  profile: { name: string };
}

function isUserPayload(data: unknown): data is UserPayload {
  return (
    typeof data === 'object' &&
    data !== null &&
    'profile' in data &&
    typeof (data as any).profile === 'object'
  );
}

const processUserData = (data: unknown) => {
  if (isUserPayload(data)) {
    console.log(data.profile.name); // Безопасно, автодополнение работает
  }
};
```

---

## 2. Безопасное приведение типов (Type Assertions)

Синтаксис принудительного приведения типа (`as Type`) обманывает компилятор, заставляя его верить разработчику «на слово», что часто маскирует неконсистентность данных бэкенда и фронтенда.

*   🔴 **Запрещено:** Использовать `as` для каста несовместимых типов или сокрытия ошибок компиляции.
*   🔴 **Запрещено:** Использовать Non-null assertion operator (знак `!`) для подавления ошибок `undefined/null`, если объект возвращается из внешнего источника (API, URL, LocalStorage).
*   🟢 **Рекомендовано:** Применять `as` исключительно при создании моков в unit-тестах или для сужения типов интерфейсов третьих библиотек, когда это невозможно сделать через Type Guards.

```ts
// 🔴 Как НЕ надо
const userId = queryParams.id!; // Crash в рантайме, если параметра нет в URL
const user = response.data as User; // Слепая вера в бэкенд

// 🟢 Как НАДО
const userId = queryParams.id ?? 'default_id'; // Безопасный fallback
```

---

## 3. `const`-объекты вместо `enum`

Стандартные TypeScript `enum` генерируют лишний оверхед-код (IIFE) после компиляции в JavaScript, плохо поддаются оптимизации сборщиком (Tree Shaking) и могут приводить к багам при использовании числовых значений.

*   🔴 **Запрещено:** Объявлять структуры перечислений через ключевое слово `enum`.
*   🟢 **Рекомендовано:** Использовать POJO (Plain Old JavaScript Object) с директивой `as const`, извлекая строковый тип через `keyof typeof`.

```ts
// 🔴 Как НЕ надо
enum OrderStatus {
  Pending = 'PENDING',
  Success = 'SUCCESS',
}

// 🟢 Как НАДО
const ORDER_STATUS = {
  Pending: 'PENDING',
  Success: 'SUCCESS',
} as const;

type OrderStatus = typeof ORDER_STATUS[keyof typeof ORDER_STATUS];
```

---

## 4. Изолированные импорты типов (`import type`)

Разделение импортов рантайм-сущностей (классы, функции, компоненты) и чистых типов данных критически важно для работы быстрых транспайлеров (esbuild, swc), используемых на платформе. Это гарантирует, что типы будут полностью удалены при сборке и не попадут в финальный бандл.

*   🔴 **Запрещено:** Импортировать интерфейсы и типы вместе с исполняемым кодом в рамках одной конструкции `import { ... }`.
*   🟢 **Рекомендовано:** Явно указывать ключевое слово `type` при импорте декларативных конструкций.

```ts
// 🔴 Как НЕ надо
import { Button, ButtonProps } from '@sbol/nova/stable';

// 🟢 Как НАДО
import { Button } from '@sbol/nova/stable';
import type { ButtonProps } from '@sbol/nova/stable';
```

---

## 5. Явная типизация дженериков (Generics)

Неявное выведение типов (type inference) для сложных платформенных утилит, сетевых запросов и стейт-менеджеров часто приводит к неконтролируемому типу `unknown` или `any` глубоко внутри логики.

*   🔴 **Запрещено:** Оставлять дженерики на откуп автоматическому выводу в методах API-клиента или при инициализации стейта, если возвращаемый тип не очевиден из аргументов.
*   🟢 **Рекомендовано:** Всегда явно передавать аргументы типов в угловых скобках `<T>`. 
*   🟢 **Рекомендовано:** При создании собственных дженерик-функций использовать сужающие ограничения (`extends`), чтобы защитить аргументы от некорректных типов.

```ts
// 🔴 Как НЕ надо (тип ответа не зафиксирован, вернулся unknown)
const response = await net({ url, method: 'GET' });

// 🟢 Как НАДО
interface UserResponse {
  id: string;
  name: string;
}
const response = await net<UserResponse>({ url, method: 'GET' });

// 🟢 Как НАДО при написании своих дженерик-утилит
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}
```

---

## 6. Типизация компонентов и React-сущностей (Props & Events)

Контракт взаимодействия с компонентом должен быть прозрачным и легко расширяемым. Inline-типизация ухудшает читаемость кода и делает невозможным экспорт типов пропсов для внешнего использования или написания тестов.

*   🔴 **Запрещено:** Описывать входящие пропсы компонента inline-конструкцией прямо в аргументах функции.
*   🔴 **Запрещено:** Использовать устаревший тип `React.FC` (или `React.FunctionComponent`), так как он неявно подмешивает `children` (в старых версиях) и усложняет работу с дженериками.
*   🔴 **Запрещено:** Использовать тип `any` для хэндлеров событий.
*   🟢 **Рекомендовано:** Выносить описание пропсов в отдельный `interface`. Использовать `interface` вместо `type` для пропсов, так как интерфейсы лучше поддаются расширению (`extends`) и компилируются TypeScript быстрее.
*   🟢 **Рекомендовано:** Явно типизировать события с помощью встроенных типов React (`React.MouseEvent`, `React.ChangeEvent`).

```tsx
// 🔴 Как НЕ надо
export const UserCard: React.FC<UserCardProps> = ({ name, children }) => ...
export const SearchInput = ({ onChange }: { onChange: (e: any) => void }) => ...

// 🟢 Как НАДО
export interface UserCardProps {
  name: string;
  age: number;
  className?: string;
}

export const UserCard = ({ name, age, className }: UserCardProps) => {
  return <div className={className}>{name}</div>;
};

// 🟢 Как НАДО для событий
export interface SearchInputProps {
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}
```

---

## 7. Строгая типизация хуков стейт-менеджера (Redux/RTK)

Приложение платформы состоит из множества контекстов, поэтому использование дефолтных хуков `useSelector` и `useDispatch` без привязки к конкретным типам вашего стора приводит к потере типов всего глобального стейта.

*   🔴 **Запрещено:** Использовать стандартные `useSelector` и `useDispatch` напрямую из библиотеки `react-redux`.
*   🟢 **Рекомендовано:** Использовать строго типизированные хуки проекта (например, `useAppSelector` и `useAppDispatch`), объявленные в инфраструктурном слое вашего модуля.

```ts
// 🔴 Как НЕ надо
import { useDispatch, useSelector } from 'react-redux';
const user = useSelector((state: any) => state.user); // Потеря типов

// 🟢 Как НАДО
import { useAppSelector, useAppDispatch } from '../store/hooks';
const user = useAppSelector((state) => state.user); // Стейт автоматически типизирован
```