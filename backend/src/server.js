const express = require('express');
const cors = require('cors');
const { searchCatalog, getSeries, getChapterImages } = require('./scraper');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/catalog', async (req, res) => {
  try {
    const q = req.query.q || '';
    const page = parseInt(req.query.page, 10) || 1;
    const data = await searchCatalog({ q, page });
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/series/:slug', async (req, res) => {
  try {
    const series = await getSeries(req.params.slug);
    res.json(series);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/chapter/:seriesSlug/:chapterSlug', async (req, res) => {
  try {
    const data = await getChapterImages(req.params.seriesSlug, req.params.chapterSlug);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`marmota-reader backend on http://localhost:${PORT}`));
