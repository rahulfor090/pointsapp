const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');

const env = require('./config/env');
const swaggerSpec = require('./config/swagger');
const { globalLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const shopRoutes = require('./routes/shop.routes');
const customerRoutes = require('./routes/customer.routes');
const transactionRoutes = require('./routes/transaction.routes');
const redemptionRoutes = require('./routes/redemption.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const adminRoutes = require('./routes/admin.routes');

function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('combined'));
  }
  app.use(globalLimiter);

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', service: 'prince-points-backend' });
  });

  app.get('/api-docs.json', (req, res) => res.json(swaggerSpec));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  const prefix = env.apiPrefix;
  app.use(`${prefix}/auth`, authRoutes);
  app.use(`${prefix}/shop`, shopRoutes);
  app.use(`${prefix}/customers`, customerRoutes);
  app.use(`${prefix}/transactions`, transactionRoutes);
  app.use(`${prefix}/redemptions`, redemptionRoutes);
  app.use(`${prefix}`, dashboardRoutes);
  app.use(`${prefix}/admin`, adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
