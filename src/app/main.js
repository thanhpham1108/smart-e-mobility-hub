import { createDemoApi } from "./backend.js";
import { startRouter } from "./router.js";
import { mountFilterPickers } from "../ui/shared/filter-picker.js";

const app = document.querySelector("#app");
mountFilterPickers(app);
startRouter(app, createDemoApi);
