const { getPool } = require('../config/db');

async function recordAuditLog({
  conn = null,
  actorType,
  actorId = null,
  shopId = null,
  action,
  entityType,
  entityId = null,
  metadata = null,
  ipAddress = null,
}) {
  const executor = conn || getPool();
  await executor.query(
    `INSERT INTO audit_logs (actor_type, actor_id, shop_id, action, entity_type, entity_id, metadata, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      actorType,
      actorId,
      shopId,
      action,
      entityType,
      entityId,
      metadata ? JSON.stringify(metadata) : null,
      ipAddress,
    ]
  );
}

module.exports = { recordAuditLog };
