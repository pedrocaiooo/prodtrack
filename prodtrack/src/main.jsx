import React from "react";
import ReactDOM from "react-dom/client";
import ProdTrack from "./App.jsx";
import "./index.css";

// Sem StrictMode de propósito: evita a dupla execução do efeito de carga
// em dev, que poderia rodar a rotina de virada de dia duas vezes.
ReactDOM.createRoot(document.getElementById("root")).render(<ProdTrack />);
