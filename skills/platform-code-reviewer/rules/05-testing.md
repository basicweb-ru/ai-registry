# Тестирование (Testing)

**Назначение:** Оценка качества тестового покрытия, изоляции зависимостей, правильности конфигурации фреймворков (Jest/Vitest), корректности мокирования API и стабильности UI-тестов.  
**Загружается:** Если есть изменения в файлах тестов `*.test.ts`, `*.spec.ts`, `*.test.tsx`, `*.spec.tsx` или в их конфигурационных файлах.

---

## 1. Релевантность тестового покрытия и изоляция

Тесты «для галочки» (без проверок) создают ложное ощущение стабильности, а сильная связность тестов со сторонними модулями приводит к их каскадному падению при малейшем изменении чужого кода.

*   🔴 **Запрещено:** Писать «пустые» тесты без логических проверок (`expect`), тестировать внутреннюю реализацию вместо поведения, а также создавать юнит-тесты с огромным количеством реальных внешних зависимостей.
*   🟢 **Рекомендовано:** Покрывать тестами чистую бизнес-логику (селекторы, редьюсеры, утилиты). В юнит-тестах изолировать тестируемую функцию, подменяя все внешние импорты и модули на легковесные моки. Каждый тест должен содержать как минимум один явный и осмысленный `expect`.

```ts
// 🔴 Как НЕ надо
test('should process user data', () => {
  const result = calculateUserBonus(user); // Нет expect — тест всегда «зеленый», даже если функция упала
});

test('should render total price', () => {
  // Тест зависит от реального подключения всего AppStore, роутера и сетевого клиента
  render(<TotalPriceComponent />); 
});

// 🟢 Как НАДО
import { calculateUserBonus } from './bonus';

describe('calculateUserBonus', () => {
  it('should correctly calculate 10% bonus for premium user', () => {
    const mockUser = { id: '1', type: 'premium', balance: 1000 };
    const result = calculateUserBonus(mockUser);
    
    expect(result).toBe(100); // Четкая проверка конкретного поведения
  });
});
```

---

## 2. Стек и целевое использование фреймворков

Смешивание инструментов или использование неподходящего фреймворка для конкретных задач (например, тестирование сложного UI через «голый» Jest без эмуляции DOM) делает тесты хрупкими и неэффективными.

*   🔴 **Запрещено:** Использовать не стандартизированные платформой библиотеки тестирования или пытаться проверять поведение интерфейса без специализированной среды эмуляции пользовательского ввода.
*   🟢 **Рекомендовано:** Для запуска юнит-тестов логики использовать `vitest` или `jest`. Для тестирования компонентов интерфейса (UI-компонентов) и их взаимодействия с пользователем обязательно использовать `@testing-library/react`.

```ts
// 🔴 Как НЕ надо
// Попытка проверить клик по кнопке через ручной вызов методов инстанса компонента
const component = new MyButtonComponent({ onClick: mockFn });
component.handleButtonClick(); 

// 🟢 Как НАДО
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MyButton } from './MyButton';

test('should call onClick handler when clicked by user', async () => {
  const handleCancel = jest.fn(); // или vi.fn() для Vitest
  render(<MyButton onClick={handleCancel}>Cancel</MyButton>);

  await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
  expect(handleCancel).toHaveBeenCalledTimes(1); // Эмуляция реального пользовательского опыта
});
```

---

## 3. Мокирование сетевого слоя (API Mocks)

Прямое мокирование глобальных методов `fetch`, `axios` или внутренних платформенных сетевых клиентов привязывает тесты к деталям реализации запросов, что приводит к поломке тестов при любом рефакторинге сетевого слоя.

*   🟡 **Предупреждение (Warning):** Переопределять методы `axios.get` / `window.fetch` напрямую в теле отдельных тестов (`jest.spyOn(axios, 'get')` и т.п.).
*   🟢 **Допустимо:** Глобальный мок `@sbol/lib.app` (включая `getNetwork`) в setup-файле тестов, как в шаблоне проекта (`.vitest/lib.app-setup.tsx`). За это замечания не ставятся.
*   🟢 **Рекомендовано:** Для ответов бэкенда использовать **MSW (Mock Service Worker)** — перехват на уровне протокола, тесты не зависят от деталей реализации запросов.

```ts
// 🟡 Как НЕ надо
import axios from 'axios';
jest.spyOn(axios, 'get').mockResolvedValue({ data: { status: 'success' } }); // Хрупко

// 🟢 Как НАДО
// В файле src/mocks/handlers.ts:
import { http, HttpResponse } from 'msw';

export const handlers = [
  http.get('/api/user/profile', () => {
    return HttpResponse.json({ id: '123', name: 'John Doe' });
  }),
];

// В самом тесте: сетевой слой компонента отработает штатно, перехваченный MSW
test('should display user name after fetching profile', async () => {
  render(<UserProfile />);
  expect(await screen.findByText('John Doe')).toBeInTheDocument();
});
```

---

## 4. Стабильность снапшотов и валидность тест-кейсов

Использование случайных данных (динамические даты, ID, `Math.random()`) делает тесты «мигающими» (flaky), а тестирование фиктивных dummy-сценариев вместо реальных сценариев модуля не защищает код от регрессии.

*   🔴 **Запрещено:** Генерировать снапшоты (Snapshot) с динамически изменяющимися данными, а также писать поверхностные UI/A11Y тесты, которые вместо тестирования изолированного бизнес-модуля гоняют сквозную dummy-авторизацию.
*   🟢 **Рекомендовано:** Гарантировать детерминированность тестов (фиксировать даты через `jest.useFakeTimers()` или фиксированные моки). UI-тесты должны фокусироваться на логике самого прикладного модуля, а не проверять базовые сквозные сценарии платформы.

```ts
// 🔴 Как НЕ надо
// Снапшот упадет завтра, так как дата изменится
test('should render current date', () => {
  const { asFragment } = render(<DateWidget date={new Date()} />);
  expect(asFragment()).toMatchSnapshot(); 
});

// 🟢 Как НАДО
test('should render fixed date correctly', () => {
  const fixedDate = new Date('2026-08-04T00:00:00Z');
  const { asFragment } = render(<DateWidget date={fixedDate} />);
  expect(asFragment()).toMatchSnapshot(); // Снапшот всегда стабилен
});
```