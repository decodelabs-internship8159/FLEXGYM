const db = require('../config/db');

async function notify(userId, title, message, type, key) {
  if (!userId) return;
  await db.query(
    `INSERT IGNORE INTO notifications(user_id,title,message,type,notification_key)
     VALUES(?,?,?,?,?)`, [userId,title,message,type,key]
  );
}

async function runNotificationChecks() {
  // Ensure membership status reflects actual dates.
  await db.query("UPDATE memberships SET status='expired' WHERE status='active' AND end_date < CURDATE()");
  const [soon] = await db.query(`
    SELECT m.id member_id,u.id user_id,u.name,mship.id membership_id,mship.end_date
    FROM memberships mship JOIN members m ON m.id=mship.member_id
    JOIN users u ON u.id=m.user_id
    WHERE mship.status='active' AND mship.end_date=DATE_ADD(CURDATE(), INTERVAL 7 DAY)`);
  for (const r of soon) {
    const [admins] = await db.query("SELECT id FROM users WHERE role='admin' AND is_active=1");
    await notify(r.user_id,'Membership expiring soon','Your membership will expire in 7 days. Please contact the gym to renew.','membership',`expiry7-member-${r.membership_id}`);
    for (const a of admins) await notify(a.id,'Membership expiring soon',`${r.name}'s membership will expire in 7 days.`,'membership',`expiry7-admin-${r.membership_id}-${a.id}`);
  }
  const [expired] = await db.query(`
    SELECT mship.id membership_id,u.id user_id,u.name
    FROM memberships mship JOIN members m ON m.id=mship.member_id JOIN users u ON u.id=m.user_id
    WHERE mship.end_date=CURDATE() - INTERVAL 1 DAY`);
  for (const r of expired)
    await notify(r.user_id,'Membership expired','Your membership has expired. Please renew your plan.','membership',`expired-${r.membership_id}`);

  const [low] = await db.query(`
    SELECT m.id member_id,u.id user_id,u.name
    FROM members m JOIN users u ON u.id=m.user_id
    WHERE NOT EXISTS (
      SELECT 1 FROM attendance a WHERE a.member_id=m.id AND a.status='present'
      AND a.attendance_date >= CURDATE() - INTERVAL 4 DAY
    ) AND m.joined_on <= CURDATE() - INTERVAL 4 DAY`);
  const [admins] = await db.query("SELECT id FROM users WHERE role='admin' AND is_active=1");
  for (const r of low) {
    await notify(r.user_id,'Low attendance reminder','You have not visited the gym for 5 days. A short workout today can help you stay consistent.','attendance',`lowatt-member-${r.member_id}-${new Date().toISOString().slice(0,10)}`);
    for (const a of admins)
      await notify(a.id,'Low member attendance',`${r.name} has not visited the gym for 5 days.`,'attendance',`lowatt-admin-${r.member_id}-${new Date().toISOString().slice(0,10)}-${a.id}`);
  }
}
module.exports = { notify, runNotificationChecks };
