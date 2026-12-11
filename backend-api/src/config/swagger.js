const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Prince Points – Multi-Shopkeeper Loyalty & Rewards API',
      version: '1.0.0',
      description:
        'Multi-tenant REST API for Prince Points shopkeeper loyalty management, WhatsApp OTP auth, immutable INR loyalty ledger, redemptions, and Super Admin RBAC.',
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
  },
  apis: [path.resolve(__dirname, '../routes/*.js')],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
