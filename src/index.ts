import express, { Application } from 'express';
import urlRoutes from './routes/urlRoutes';

const app: Application = express();
const PORT = process.env.PORT || 8080;

app.use(express.json());


app.use('/urls', urlRoutes);

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  console.log(`URLs endpoint available at http://localhost:${PORT}/urls`);
});

export default app;