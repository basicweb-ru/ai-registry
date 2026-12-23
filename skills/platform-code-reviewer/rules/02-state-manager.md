# Управление состоянием (State Management)

**Назначение:** Оценка архитектуры Redux Toolkit, иммутабельности, работы с селекторами, нормализации данных и интеграции с платформенным API.  
**Загружается:** Если есть изменения в файлах, содержащих `store`, `slice`, `selectors`, `thunk`, а также в любых файлах логики `*.ts` или `*.tsx`.

---

## 1. Чистая иммутабельность и декомпозиция Slice

Прямая мутация состояния вне экосистемы Redux Toolkit ломает механизм отслеживания изменений React, приводит к пропущенным рендерам и трудноловимым багам. Классический Redux-подход с ручным написанием экшенов создает избыточный шаблонный код (boilerplate).

*   🔴 **Запрещено:** Мутировать `state` напрямую вне слайсов, писать ручные редьюсеры/экшены или выносить сложную бизнес-логику трансформации данных внутрь UI-компонентов.
*   🟢 **Рекомендовано:** Описывать логику исключительно через `createSlice`. Мутирующий синтаксис допускается строго внутри редьюсеров слайса (благодаря встроенному Immer). Экспортировать наружу только сгенерированные экшены и сам редьюсер.

```ts
// 🔴 Как НЕ надо
// Вне слайса или в компоненте:
state.user.profile.name = 'John'; 

// Ручной редьюсер в стиле старого Redux:
const userReducer = (state = initialState, action) => {
  if (action.type === 'SET_USER') return { ...state, data: action.payload };
  return state;
};

// 🟢 Как НАДО
const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUserName(state, action: PayloadAction<string>) {
      state.profile.name = action.payload; // Мутация безопасна внутри createSlice
    },
  },
});

export const { setUserName } = userSlice.actions;
export default userSlice.reducer;
```

---

## 2. Асинхронные операции через Thunks

Нетипизированные асинхронные экшены или отсутствие обработки жизненного цикла запроса приводят к падению приложения в рантайме и отсутствию индикаторов загрузки (лоадеров) в интерфейсе.

*   🔴 **Запрещено:** Использовать `any` в аргументах или возвращаемых значениях асинхронных функций, а также игнорировать стадии выполнения запроса, если они влияют на UI.
*   🟢 **Рекомендовано:** Реализовать побочные эффекты через `createAsyncThunk` со строгой типизацией аргументов и стейта платформы. Обрабатывать стадии `pending`, `fulfilled` и `rejected` внутри `extraReducers`.

```ts
// 🔴 Как НЕ надо
export const fetchUser = (id: any) => async (dispatch: any) => {
  const res = await fetch(`/api/user/${id}`);
  dispatch({ type: 'USER_LOADED', payload: await res.json() });
};

// 🟢 Как НАДО
export const fetchUserById = createAsyncThunk<User, string, { state: RootState }>(
  'user/fetchById',
  async (userId, { rejectWithValue }) => {
    try {
      return await userService.getById(userId);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// В слайсе:
builder
  .addCase(fetchUserById.pending, (state) => { state.isLoading = true; })
  .addCase(fetchUserById.fulfilled, (state, action) => {
    state.isLoading = false;
    state.data = action.payload;
  });
```

---

## 3. Мемоизация и доступ к Store через селекторы

Прямое обращение к объекту стейта из хуков или возвращение новых ссылок (через `.map()`, `.filter()`) в немемоизированных функциях заставляет React перерисовывать компоненты при любом изменении стора, критически снижая производительность.

*   🔴 **Запрещено:** Писать инлайн-селекторы с доступом вида `state.module.user` прямо в хуке `useSelector` или генерировать новые ссылки на данные без мемоизации.
*   🟢 **Рекомендовано:** Выносить любой доступ к стору в отдельные функции-селекторы. Для любых вычислений, фильтраций и комбинирования данных использовать `createSelector` для кэширования результатов. Использовать строго типизированный хук платформы `useAppSelector`.

```ts
// 🔴 Как НЕ надо
// В компоненте: вызов фильтрации при каждом рендере стора создает новый массив
const activeUsers = useAppSelector(state => state.users.list.filter(u => u.active));

// 🟢 Как НАДО
// В файле selectors.ts:
const selectUsersState = (state: RootState) => state.users;

export const selectActiveUsers = createSelector(
  [selectUsersState],
  (users) => users.list.filter(user => user.active) // Результат мемоизирован
);

// В компоненте:
const activeUsers = useAppSelector(selectActiveUsers);
```

---

## 4. Нормализация структуры данных

Хранение глубоко вложенных массивов и древовидных структур усложняет обновление вложенных элементов (требуется обходить дерево объектов), замедляет поиск данных до `O(N)` и провоцирует ошибки дублирования данных.

*   🔴 **Запрещено:** Хранить сырые реляционные списки и объекты с бэкенда в виде глубоко вложенных структур.
*   🟢 **Рекомендовано:** Нормализовать структуры данных к плоскому виду `{ ids: [], entities: {} }`. Для автоматизации этого процесса использовать встроенный инструмент `@reduxjs/toolkit` — `createEntityAdapter`.

```ts
// 🔴 Как НЕ надо
interface State {
  articles: Array<{ id: string; title: string; comments: Comment[] }>; // Вложенность
}

// 🟢 Как НАДО
const articlesAdapter = createEntityAdapter<Article>({
  selectId: (article) => article.id,
});

const articlesSlice = createSlice({
  name: 'articles',
  initialState: articlesAdapter.getInitialState({ isLoading: false }),
  reducers: {
    addArticles: articlesAdapter.addMany,
    updateArticle: articlesAdapter.updateOne,
  },
});
```

---

## 5. Платформенный слой API и кэширование

Прямой импорт сетевых клиентов (например, `axios` или `fetch`) во внешних модулях ломает изоляцию, дублирует одинаковые запросы к серверу от разных компонентов и делает невозможным глобальное управление заголовками или авторизацией на уровне платформы.

*   🔴 **Запрещено:** Вызывать `axios` / `fetch` напрямую внутри Thunk, а также использовать Message Bus (шину событий) для прокидывания данных сетевых запросов между независимыми модулями.
*   🟢 **Рекомендовано:** Выполнять все запросы строго через платформенный инструмент `getNetwork`. Для дедупликации запросов и связывания независимых модулей использовать встроенный кэширующий слой `getNetwork.cache`.

```ts
// 🔴 Как НЕ надо
import axios from 'axios';

export const fetchData = createAsyncThunk('data/fetch', async () => {
  const response = await axios.get('/api/data'); // Напрямую через стороннюю библиотеку
  return response.data;
});

// 🟢 Как НАДО
import { getNetwork } from '@sbol/lib.app';

export const fetchData = createAsyncThunk('data/fetch', async () => {
  // Используется платформенный клиент (см. rules/00-platform-core.md, п. 1)
  const net = getNetwork('UFS');
  const response = await net({ url, method: 'GET' });
  return response.data;
});
```