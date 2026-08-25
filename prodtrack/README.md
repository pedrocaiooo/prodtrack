# ProdTrack

App de tracking de produtividade offline (Board diário, Calendário e Métricas).

## Rodar localmente

Requer Node.js 18+.

```bash
npm install
npm run dev
```

Abre em `http://localhost:5173`. Os dados ficam salvos no `localStorage` do
navegador (Board, sessões, hábitos, assuntos e ajustes persistem entre sessões).

## Build de produção

```bash
npm run build      # gera a pasta dist/
npm run preview    # serve o build localmente
```

## Backup dos dados

Use o ícone de **ajustes** (engrenagem, canto superior direito) para
exportar/importar um `.json` com todos os seus dados, ou restaurar a sessão
anterior.

## Notas

- Persistência via `localStorage` (objeto `store` no topo de `src/App.jsx`).
  Para virar um app desktop com banco de verdade, troque esse objeto pelos
  handlers IPC -> Prisma/SQLite descritos na arquitetura.
- Notificações e som de fim de ciclo dependem de permissão do navegador.
