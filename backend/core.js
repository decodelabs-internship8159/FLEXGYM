const router = require('express').Router();
const db = require('../config/db');
const { auth,allow } = require('../middleware/auth');
const { notify } = require('../services/notifications');
router.use(auth);

router.get('/dashboard', async (req,res)=>{
 try {
  const role=req.user.role;
  if(role==='admin'){
   const [[counts]]=await db.query(`SELECT
    (SELECT COUNT(*) FROM members) totalMembers,
    (SELECT COUNT(DISTINCT member_id) FROM memberships WHERE status='active' AND start_date<=CURDATE() AND end_date>=CURDATE()) activeMembers,
    (SELECT COUNT(*) FROM memberships WHERE status='expired' OR end_date<CURDATE()) expiredMemberships,
    (SELECT COUNT(*) FROM memberships WHERE status='active' AND end_date BETWEEN CURDATE() AND CURDATE()+INTERVAL 7 DAY) expiringSoon,
    (SELECT COUNT(*) FROM trainers) totalTrainers,
    (SELECT COUNT(*) FROM attendance WHERE attendance_date=CURDATE() AND status='present') todayAttendance,
    (SELECT COUNT(*) FROM attendance WHERE YEAR(attendance_date)=YEAR(CURDATE()) AND MONTH(attendance_date)=MONTH(CURDATE()) AND status='present') monthlyAttendance`);
   const [recent]=await db.query(`SELECT u.name,a.attendance_date,a.status FROM attendance a JOIN members m ON m.id=a.member_id JOIN users u ON u.id=m.user_id ORDER BY a.id DESC LIMIT 6`);
   return res.json({role,counts,recent});
  }
  if(role==='trainer'){
   const [[t]]=await db.query('SELECT id FROM trainers WHERE user_id=?',[req.user.id]);
   if(!t) return res.json({role,counts:{assignedMembers:0,todayAttendance:0}});
   const [[counts]]=await db.query(`SELECT (SELECT COUNT(*) FROM members WHERE trainer_id=?) assignedMembers,
    (SELECT COUNT(*) FROM attendance a JOIN members m ON m.id=a.member_id WHERE m.trainer_id=? AND a.attendance_date=CURDATE() AND a.status='present') todayAttendance`,[t.id,t.id]);
   return res.json({role,counts});
  }
  const [[m]]=await db.query('SELECT id FROM members WHERE user_id=?',[req.user.id]);
  if(!m) return res.json({role,counts:{totalAttendance:0}});
  const [[counts]]=await db.query(`SELECT COUNT(*) totalAttendance,
    SUM(attendance_date=CURDATE()) todayAttendance FROM attendance WHERE member_id=? AND status='present'`,[m.id]);
  const [membership]=await db.query(`SELECT ms.*,p.name plan_name,p.price FROM memberships ms JOIN membership_plans p ON p.id=ms.plan_id WHERE ms.member_id=? ORDER BY ms.id DESC LIMIT 1`,[m.id]);
  const [recent]=await db.query('SELECT attendance_date,status FROM attendance WHERE member_id=? ORDER BY attendance_date DESC LIMIT 7',[m.id]);
  res.json({role,counts,membership:membership[0]||null,recent});
 } catch(e){console.error(e);res.status(500).json({message:'Dashboard could not load.'});}
});

router.get('/members',allow('admin','trainer'),async(req,res)=>{
 const params=[]; let where='WHERE u.is_active=1';
 if(req.user.role==='trainer'){const [[t]]=await db.query('SELECT id FROM trainers WHERE user_id=?',[req.user.id]); where+=' AND m.trainer_id=?';params.push(t?.id||0);}
 const [rows]=await db.query(`SELECT m.id,u.name,u.email,m.phone,m.joined_on,m.trainer_id,
 (SELECT end_date FROM memberships x WHERE x.member_id=m.id ORDER BY x.id DESC LIMIT 1) expiry_date
 FROM members m JOIN users u ON u.id=m.user_id ${where} ORDER BY m.id DESC`,params);
 res.json(rows);
});
router.post('/members',allow('admin'),async(req,res)=>{
 const name=String(req.body.name||'').trim(),email=String(req.body.email||'').trim().toLowerCase(),phone=String(req.body.phone||'').trim(),password=String(req.body.password||'Member@123');
 if(!name||!email||password.length<8)return res.status(400).json({message:'Name, valid email and password (8+ characters) are required.'});
 if(!/^[^\s@]+@[^\s@]+\.(com|edu)$/i.test(email))return res.status(400).json({message:'Use an email ending in .com or .edu.'});
 const bcrypt=require('bcryptjs'),c=await db.getConnection();
 try{await c.beginTransaction();const [u]=await c.query("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'member')",[name,email,await bcrypt.hash(password,12)]);await c.query('INSERT INTO members(user_id,phone,joined_on) VALUES(?,?,CURDATE())',[u.insertId,phone||null]);await c.commit();res.status(201).json({message:'Member added successfully.',id:u.insertId});}
 catch(e){await c.rollback();res.status(e.code==='ER_DUP_ENTRY'?409:500).json({message:e.code==='ER_DUP_ENTRY'?'This email is already registered.':'Could not add member.'});}finally{c.release();}
});
router.put('/members/:id',allow('admin'),async(req,res)=>{
 const {name,email,phone}=req.body;const normalized=String(email||'').trim().toLowerCase();
 if(!String(name||'').trim()||!normalized)return res.status(400).json({message:'Name and email are required.'});
 try{const [r]=await db.query('UPDATE users u JOIN members m ON m.user_id=u.id SET u.name=?,u.email=?,m.phone=? WHERE m.id=?',[String(name).trim(),normalized,String(phone||'').trim()||null,req.params.id]);if(!r.affectedRows)return res.status(404).json({message:'Member not found.'});res.json({message:'Member details updated.'});}
 catch(e){res.status(e.code==='ER_DUP_ENTRY'?409:500).json({message:e.code==='ER_DUP_ENTRY'?'Email is already used.':'Could not update member.'});}
});
router.delete('/members/:id',allow('admin'),async(req,res)=>{
 const [r]=await db.query("UPDATE users u JOIN members m ON m.user_id=u.id SET u.is_active=0 WHERE m.id=?",[req.params.id]);
 if(!r.affectedRows)return res.status(404).json({message:'Member not found.'});
 await db.query("UPDATE memberships SET status='cancelled' WHERE member_id=? AND status='active'",[req.params.id]);
 res.json({message:'Member removed from active gym membership. Historical records were kept.'});
});
router.get('/trainers',allow('admin'),async(req,res)=>{
 const [rows]=await db.query('SELECT t.id,u.name,u.email,t.specialization,t.phone FROM trainers t JOIN users u ON u.id=t.user_id ORDER BY u.name');res.json(rows);
});
router.post('/trainers',allow('admin'),async(req,res)=>{
 const {name,email,password,specialization,phone}=req.body;
 if(!name||!email||!password||password.length<8)return res.status(400).json({message:'Name, email and password (8+ characters) required.'});if(!/^[^\s@]+@[^\s@]+\.(com|edu)$/i.test(String(email).trim()))return res.status(400).json({message:'New trainer accounts require a valid .com or .edu email address.'});
 const normalizedEmail=String(email).trim().toLowerCase();
 const bcrypt=require('bcryptjs'),c=await db.getConnection();
 try{await c.beginTransaction();const [u]=await c.query("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'trainer')",[name.trim(),normalizedEmail,await bcrypt.hash(password,12)]);
 await c.query('INSERT INTO trainers(user_id,specialization,phone) VALUES(?,?,?)',[u.insertId,specialization||null,phone||null]);await c.commit();res.status(201).json({message:'Trainer created.'});}
 catch(e){await c.rollback();res.status(e.code==='ER_DUP_ENTRY'?409:500).json({message:e.code==='ER_DUP_ENTRY'?'Email already exists.':'Could not create trainer.'});}finally{c.release();}
});
router.get('/plans',async(req,res)=>{const [r]=await db.query('SELECT * FROM membership_plans ORDER BY price');res.json(r);});
router.post('/plans',allow('admin'),async(req,res)=>{
 const cleanName=String(name||'').trim();
 if(!cleanName||Number(duration_days)<1||!Number.isFinite(Number(price))||Number(price)<0)return res.status(400).json({message:'Enter a plan name, positive duration and valid price.'});
 const [[duplicate]]=await db.query('SELECT id FROM membership_plans WHERE LOWER(TRIM(name))=LOWER(?) LIMIT 1',[cleanName]);
 if(duplicate)return res.status(409).json({message:'A membership plan with this name already exists. Please choose a different name or edit the existing plan.'});
 const [r]=await db.query('INSERT INTO membership_plans(name,duration_days,price,description) VALUES(?,?,?,?)',[cleanName,Number(duration_days),Number(price),String(description||'').trim()||null]);res.status(201).json({id:r.insertId,message:'Plan created.'});
});
router.put('/plans/:id',allow('admin'),async(req,res)=>{
 const {name,duration_days,price,description,is_active}=req.body;const cleanName=String(name||'').trim();
 if(!cleanName||Number(duration_days)<1||!Number.isFinite(Number(price))||Number(price)<0)return res.status(400).json({message:'Enter a plan name, positive duration and valid price.'});
 const [[duplicate]]=await db.query('SELECT id FROM membership_plans WHERE LOWER(TRIM(name))=LOWER(?) AND id<>? LIMIT 1',[cleanName,req.params.id]);
 if(duplicate)return res.status(409).json({message:'Another membership plan already uses this name. Choose a unique name.'});
 const [result]=await db.query('UPDATE membership_plans SET name=?,duration_days=?,price=?,description=?,is_active=? WHERE id=?',[cleanName,Number(duration_days),Number(price),String(description||'').trim()||null,is_active===false?0:1,req.params.id]);
 if(!result.affectedRows)return res.status(404).json({message:'Membership plan not found.'});res.json({message:'Membership plan updated successfully.'});
});
router.delete('/plans/:id',allow('admin'),async(req,res)=>{
 const [[plan]]=await db.query('SELECT id FROM membership_plans WHERE id=?',[req.params.id]);if(!plan)return res.status(404).json({message:'Membership plan not found.'});
 const [[used]]=await db.query('SELECT COUNT(*) total FROM memberships WHERE plan_id=?',[req.params.id]);
 if(Number(used.total)>0){await db.query('UPDATE membership_plans SET is_active=0 WHERE id=?',[req.params.id]);return res.json({message:'This plan has membership history, so it was deactivated instead of permanently deleted. Existing member records are preserved.'});}
 await db.query('DELETE FROM membership_plans WHERE id=?',[req.params.id]);res.json({message:'Membership plan deleted successfully.'});
});
router.post('/memberships/assign',allow('admin'),async(req,res)=>{
 const {member_id,plan_id,start_date}=req.body;
 const [[p]]=await db.query('SELECT duration_days FROM membership_plans WHERE id=? AND is_active=1',[plan_id]);
 if(!p)return res.status(400).json({message:'Select an active membership plan.'});
 const start=start_date||new Date().toISOString().slice(0,10);
 await db.query(`INSERT INTO memberships(member_id,plan_id,start_date,end_date,status)
 VALUES(?,?,?,DATE_ADD(?,INTERVAL ? DAY),'active')`,[member_id,plan_id,start,start,p.duration_days]);
 const [[m]]=await db.query('SELECT user_id FROM members WHERE id=?',[member_id]);
 await notify(m.user_id,'Membership activated','Your gym membership has been activated.','membership',`assigned-${member_id}-${Date.now()}`);
 res.status(201).json({message:'Membership assigned.'});
});
router.post('/memberships/renew',allow('admin'),async(req,res)=>{
 const {member_id,plan_id}=req.body;const [[p]]=await db.query('SELECT duration_days FROM membership_plans WHERE id=?',[plan_id]);
 if(!p)return res.status(400).json({message:'Plan not found.'});
 const [[last]]=await db.query("SELECT end_date FROM memberships WHERE member_id=? AND status='active' ORDER BY end_date DESC LIMIT 1",[member_id]);
 const start=last?.end_date && last.end_date>=new Date().toISOString().slice(0,10)?last.end_date:new Date().toISOString().slice(0,10);
 await db.query("INSERT INTO memberships(member_id,plan_id,start_date,end_date,status) VALUES(?,?,?,DATE_ADD(?,INTERVAL ? DAY),'active')",[member_id,plan_id,start,start,p.duration_days]);
 const [[m]]=await db.query('SELECT user_id FROM members WHERE id=?',[member_id]);
 await notify(m.user_id,'Membership renewed','Your membership has been renewed successfully.','membership',`renew-${member_id}-${Date.now()}`);
 const [admins]=await db.query("SELECT id FROM users WHERE role='admin'");
 for(const a of admins) await notify(a.id,'Membership renewed',`Member #${member_id} renewed a membership.`,'membership',`renew-admin-${member_id}-${Date.now()}-${a.id}`);
 res.json({message:'Membership renewed.'});
});
router.get('/attendance',async(req,res)=>{
 let sql=`SELECT a.id,a.member_id,u.name member_name,a.attendance_date,a.status,a.marked_by
 FROM attendance a JOIN members m ON m.id=a.member_id JOIN users u ON u.id=m.user_id`;
 const params=[];
 if(req.user.role==='member'){sql+=' WHERE m.user_id=?';params.push(req.user.id);}
 if(req.user.role==='trainer'){const [[t]]=await db.query('SELECT id FROM trainers WHERE user_id=?',[req.user.id]);sql+=' WHERE m.trainer_id=?';params.push(t?.id||0);}
 if(req.query.member_id && req.user.role==='admin'){sql+=' WHERE a.member_id=?';params.push(req.query.member_id);}
 sql+=' ORDER BY a.attendance_date DESC,a.id DESC LIMIT 250';
 const [r]=await db.query(sql,params);res.json(r);
});
router.post('/attendance',allow('admin','trainer'),async(req,res)=>{
 const {member_id,status='present',attendance_date}=req.body;
 if(!member_id||!['present','absent'].includes(status))return res.status(400).json({message:'Member and valid status are required.'});
 if(req.user.role==='trainer'){
  const [[t]]=await db.query('SELECT id FROM trainers WHERE user_id=?',[req.user.id]);
  const [[m]]=await db.query('SELECT id FROM members WHERE id=? AND trainer_id=?',[member_id,t?.id||0]);
  if(!m)return res.status(403).json({message:'You can only mark attendance for assigned members.'});
 }
 try{
  await db.query('INSERT INTO attendance(member_id,marked_by,attendance_date,status) VALUES(?,?,?,?)',[member_id,req.user.id,attendance_date||new Date().toISOString().slice(0,10),status]);
  const [[m]]=await db.query('SELECT user_id FROM members WHERE id=?',[member_id]);
  await notify(m.user_id,'Attendance updated',`Your attendance was marked ${status}.`,'attendance',`attendance-${member_id}-${attendance_date||new Date().toISOString().slice(0,10)}`);
  res.status(201).json({message:'Attendance saved.'});
 }catch(e){res.status(e.code==='ER_DUP_ENTRY'?409:500).json({message:e.code==='ER_DUP_ENTRY'?'Attendance has already been recorded for this member today.':'Could not save attendance.'});}
});
router.get('/notifications',async(req,res)=>{
 const [r]=await db.query('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100',[req.user.id]);res.json(r);
});
router.get('/notifications/unread-count',async(req,res)=>{
 const [[r]]=await db.query('SELECT COUNT(*) count FROM notifications WHERE user_id=? AND is_read=0',[req.user.id]);res.json(r);
});
router.patch('/notifications/:id/read',async(req,res)=>{
 const [r]=await db.query('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?',[req.params.id,req.user.id]);
 res.json({message:'Notification updated.'});
});
router.patch('/notifications/read-all',async(req,res)=>{
 await db.query('UPDATE notifications SET is_read=1 WHERE user_id=?',[req.user.id]);res.json({message:'All notifications marked as read.'});
});
module.exports=router;
