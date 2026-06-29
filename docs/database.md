# Модель базы данных

SQLite хранит пользователей, определения квизов и неизменяемую историю игровых сессий. Внешние ключи включены, каскадное удаление не оставляет «осиротевших» вопросов и ответов.

```mermaid
erDiagram
  USERS ||--o{ QUIZZES : creates
  USERS ||--o{ SESSIONS : hosts
  USERS ||--o{ SESSION_PLAYERS : joins
  USERS ||--o{ ANSWERS : submits
  QUIZZES ||--|{ QUESTIONS : contains
  QUIZZES ||--o{ SESSIONS : launches
  SESSIONS ||--o{ SESSION_PLAYERS : has
  SESSIONS ||--o{ ANSWERS : records
  QUESTIONS ||--o{ ANSWERS : receives

  USERS {
    integer id PK
    text name
    text email UK
    text password_hash
    text role
    datetime created_at
  }
  QUIZZES {
    integer id PK
    integer organizer_id FK
    text title
    text category
    integer time_limit
    text rules
  }
  QUESTIONS {
    integer id PK
    integer quiz_id FK
    text text
    text image_url
    text type
    json options_json
    json correct_json
    integer points
  }
  SESSIONS {
    integer id PK
    integer quiz_id FK
    text room_code UK
    text status
    integer current_question_index
    integer question_started_at
  }
  SESSION_PLAYERS {
    integer session_id PK,FK
    integer user_id PK,FK
    integer score
  }
  ANSWERS {
    integer id PK
    integer session_id FK
    integer question_id FK
    integer user_id FK
    json answers_json
    boolean is_correct
    integer points
    integer time_ms
  }
```

## Ограничения целостности

- `users.email` и `sessions.room_code` уникальны;
- пара `(session_id, user_id)` не позволяет войти в одну игру дважды;
- тройка `(session_id, question_id, user_id)` не позволяет отправить повторный ответ;
- тип вопроса ограничен значениями `single` и `multiple`;
- статус сессии ограничен значениями `lobby`, `active`, `revealing`, `finished`;
- все игровые проверки дополнительно выполняются на сервере, поэтому клиент не может продлить таймер или начислить себе баллы.

## Путь миграции

Для production схема переносится в PostgreSQL без изменения сущностей. JSON-массивы вариантов можно оставить как `jsonb`; при необходимости аналитики ответы выносятся в отдельные нормализованные таблицы. Для нескольких экземпляров Node.js серверов добавляется Redis adapter Socket.IO.
