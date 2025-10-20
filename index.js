const express = require('express');
const app = express();
app.use(express.json());

const monday = require('@mondaycom/apps-sdk');

// ========== CONFIGURATION ==========
const RATE_CARD_BOARD_ID = '2027800626';
const HOURLY_RATE_COLUMN_ID = 'numeric_mksdhr6p';
// ===================================

// Your main function
async function handleRateCardLookup(payload, token) {
  try {
    console.log('🚀 Rate card automation started');
    
    if (!payload) {
      return { success: false, error: 'No payload received' };
    }

    const boardId = payload.boardId;
    const itemId = payload.itemId;
    const assignedPerson = payload.assignedPerson;

    console.log('Processing assignment for user:', assignedPerson?.id);

    if (!assignedPerson?.id) {
      return { success: false, error: 'No assigned person' };
    }

    // 1. Get person's name
    const userQuery = `query { users(ids: ${assignedPerson.id}) { name } }`;
    const userResult = await monday.api(userQuery, { token });
    const personName = userResult?.data?.users?.[0]?.name;

    console.log('Assigned person name:', personName);

    if (!personName) {
      return { success: false, error: 'No person name found' };
    }

    // 2. Search rate card board
    const rateCardQuery = `query { boards(ids: ${RATE_CARD_BOARD_ID}) { items { name column_values { id text } } } }`;
    const rateCardResult = await monday.api(rateCardQuery, { token });
    const items = rateCardResult?.data?.boards?.[0]?.items || [];

    console.log('Found items in rate card:', items.length);

    // 3. Find matching person by name
    let hourlyRate = null;
    for (const item of items) {
      if (item.name === personName) {
        console.log('✅ Found matching person:', personName);
        
        // 4. Extract hourly rate
        for (const column of item.column_values) {
          if (column.id === HOURLY_RATE_COLUMN_ID) {
            hourlyRate = column.text;
            console.log('💰 Found hourly rate:', hourlyRate);
            break;
          }
        }
        break;
      }
    }

    if (hourlyRate) {
      // 5. Update main item with hourly rate
      const updateMutation = `mutation { change_multiple_column_values(item_id: ${itemId}, board_id: ${boardId}, column_values: "{\\"${HOURLY_RATE_COLUMN_ID}\\": \\"${hourlyRate}\\"}") { id } }`;
      await monday.api(updateMutation, { token });
      
      console.log('✅ Successfully updated hourly rate');
      return { success: true, message: `Hourly rate $${hourlyRate} applied` };
    }

    return { success: false, error: 'Person not found in rate card' };

  } catch (error) {
    console.error('💥 Error:', error.message);
    return { success: false, error: error.message };
  }
}

// Webhook endpoint for Monday.com automations
app.post('/webhook', async (req, res) => {
  try {
    console.log('📩 Webhook received');
    const { payload, token } = req.body;
    const result = await handleRateCardLookup(payload, token);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Default endpoint for direct calls
app.post('/', async (req, res) => {
  try {
    console.log('📩 Direct call received');
    const { payload, token } = req.body;
    const result = await handleRateCardLookup(payload, token);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({ status: 'OK', message: 'Auto Rate Card App is running' });
});

// Start server on port 8080
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
});

// Export for both scenarios
module.exports = handleRateCardLookup;