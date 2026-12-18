import "./env";
import { createDefaultApp } from "./app";

const app = createDefaultApp();

app.listen(4000, () => {
  console.log("API running on 4000");
});
