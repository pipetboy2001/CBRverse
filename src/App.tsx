import React from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import { ComicReaderPage, AdminPage } from "./pages";
import "./App.css";

// No hay router: es la única ruta especial que necesitamos.
const App: React.FC = () => {
  if (window.location.pathname === "/admin") return <AdminPage />;
  return <ComicReaderPage />;
};

export default App;
