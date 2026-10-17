# Endpoints antigos

[Ver os novos endpoints](ENDPOINTS_NOVOS.md)


## `biblioteca_cursinho_frontend`

### Pagina de login

| Metodo | Endpoint |
| --- | --- |
| `POST` | `/login` |

### Pagina de usuarios

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/usuarios` |
| `GET` | `/usuarios/atrasados` |
| `POST` | `/usuarios/batch` |
| `PUT` | `/usuarios/:id` |
| `DELETE` | `/usuarios/:id` |

### Pagina de novo usuario

| Metodo | Endpoint |
| --- | --- |
| `POST` | `/usuarios` |

### Modal de edicao de usuario

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/usuarios/:id` |

### Pagina de livros

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/livros` |
| `DELETE` | `/livros/isbn/:isbn` |
| `POST` | `/livros/import` |

### Pagina de adicionar livro

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/autores` |
| `POST` | `/livros` |
| `POST` | `/livros/autor` |

### Componente de selecao/criacao de autores

| Metodo | Endpoint |
| --- | --- |
| `POST` | `/autores` |

### Pagina de editar livro

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/livros/isbn/:isbn` |
| `GET` | `/autores` |
| `PUT` | `/livros/:id` |
| `POST` | `/exemplares/adicionar` |
| `DELETE` | `/exemplares/:codigo` |

### Pagina de emprestimos

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/emprestimos` |
| `DELETE` | `/emprestimos/:usuario_id/:exemplar_codigo/:data_inicio` |
| `PATCH` | `/emprestimos/:usuario_id/:exemplar_codigo/:data_inicio/renovar` |
| `PATCH` | `/emprestimos/:usuario_id/:exemplar_codigo/:data_inicio/devolver` |

### Pagina de adicionar emprestimo

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/livros` |
| `GET` | `/livros/:isbn/exemplares-disponiveis` |
| `GET` | `/usuarios/search?q=...` |
| `GET` | `/usuarios/:id` |
| `POST` | `/emprestimos` |

### Pagina de reservas

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/reservas` |

### Pagina de adicionar reserva

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/livros` |
| `GET` | `/livros/:isbn/exemplares-indisponiveis` |
| `GET` | `/usuarios/search?q=...` |
| `POST` | `/reservas` |

### Pagina de penalidades

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/penalidade` |
| `DELETE` | `/penalidade/:usuario_id/:exemplar_codigo/:emprestimo_data_inicio/:data_aplicacao` |
| `PATCH` | `/penalidade/:usuario_id/:exemplar_codigo/:emprestimo_data_inicio/:data_aplicacao/cumprida` |

### Pagina de adicionar penalidade

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/penalidade/tipos` |
| `GET` | `/penalidade/causas` |
| `POST` | `/penalidade` |

## `carteirinha_virtual`

### Componente `LibraryCard`

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/usuarios/:id/resumo` |

### Componente `BooksCatalog`

| Metodo | Endpoint |
| --- | --- |
| `GET` | `/livros` |
| `POST` | `/reservas/carteirinha` |


