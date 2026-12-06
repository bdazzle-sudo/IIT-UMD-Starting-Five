const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Connect to AWS RDS PostgreSQL using the DATABASE_URL environment variable in Elastic Beanstalk
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// 1. LIST ALL PLAYERS
app.get('/api/players', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM players ORDER BY player_id ASC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error fetching players' });
  }
});

// 2. GENERATE RANDOM STARTING 5 (One per position: PG, SG, SF, PF, C)
app.get('/api/players/random-team', async (req, res) => {
  try {
    const query = `
      SELECT DISTINCT ON (position) player_id, first_name, last_name, position
      FROM players
      ORDER BY position, RANDOM();
    `;
    const result = await pool.query(query);
    
    // Sort in standard basketball position order (PG -> SG -> SF -> PF -> C)
    const order = { PG: 1, SG: 2, SF: 3, PF: 4, C: 5 };
    const sorted = result.rows.sort((a, b) => order[a.position] - order[b.position]);
    res.json(sorted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error generating starting lineup' });
  }
});

// 3. ADD A PLAYER
app.post('/api/players', async (req, res) => {
  const { first_name, last_name, position } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO players (first_name, last_name, position) VALUES ($1, $2, $3) RETURNING *',
      [first_name, last_name, position]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'Invalid player data or position' });
  }
});

// 4. UPDATE A PLAYER
app.put('/api/players/:id', async (req, res) => {
  const { id } = req.params;
  const { first_name, last_name, position } = req.body;
  try {
    const result = await pool.query(
      'UPDATE players SET first_name = $1, last_name = $2, position = $3 WHERE player_id = $4 RETURNING *',
      [first_name, last_name, position, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Player not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'Error updating player' });
  }
});

// 5. DELETE A PLAYER
app.delete('/api/players/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM players WHERE player_id = $1', [id]);
    res.json({ message: 'Player deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error deleting player' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});