const path=require('path');require('dotenv').config({path:path.join(__dirname,'.env')});
const bcrypt=require('bcryptjs'),db=require('./config/db');
(async()=>{
 let conn;
 try{
  conn=await db.getConnection();
  const accounts=[
   ['Gym Admin','admin@gym.local','Admin@123','admin'],
   ['Demo Trainer','trainer@gym.local','Trainer@123','trainer'],
   ['Demo Member','member@gym.local','Member@123','member']
  ];
  const ids={};
  for(const [name,email,password,role] of accounts){
   const [old]=await conn.query('SELECT id FROM users WHERE email=?',[email]);
   if(old.length){ids[role]=old[0].id;continue;}
   const [r]=await conn.query('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)',[name,email,await bcrypt.hash(password,12),role]);ids[role]=r.insertId;
  }
  const [[tr]] = await conn.query('SELECT id FROM trainers WHERE user_id=?',[ids.trainer]);
  const trainerId=tr?.id || (await conn.query('INSERT INTO trainers(user_id,specialization) VALUES(?,?)',[ids.trainer,'Strength & Conditioning']))[0].insertId;
  const [[mem]]=await conn.query('SELECT id FROM members WHERE user_id=?',[ids.member]);
  let memberId=mem?.id;
  if(!memberId) memberId=(await conn.query('INSERT INTO members(user_id,trainer_id,phone,joined_on) VALUES(?,?,?,CURDATE())',[ids.member,trainerId,'03000000000']))[0].insertId;
  const [[plans]]=await conn.query('SELECT COUNT(*) n FROM membership_plans');
  if(!plans.n){
   await conn.query("INSERT INTO membership_plans(name,duration_days,price,description) VALUES ('Monthly Plan',30,3000,'Gym access for 30 days'),('3 Months Plan',90,8000,'Gym access for 90 days'),('6 Months Plan',180,14500,'Gym access for 180 days'),('Yearly Plan',365,26000,'Gym access for 365 days')");
  }
  const [[has]]=await conn.query('SELECT COUNT(*) n FROM memberships WHERE member_id=?',[memberId]);
  if(!has.n){const [[p]]=await conn.query("SELECT id,duration_days FROM membership_plans WHERE name='Monthly Plan' LIMIT 1");await conn.query("INSERT INTO memberships(member_id,plan_id,start_date,end_date,status) VALUES(?,?,CURDATE(),DATE_ADD(CURDATE(),INTERVAL ? DAY),'active')",[memberId,p.id,p.duration_days]);}
  console.log('Seed complete. Demo accounts are ready.');
 }catch(e){console.error('Seed failed:',e.message);console.error('Check that MySQL Server is running, database/database.sql was executed, and backend/.env is correct.');process.exitCode=1;}finally{if(conn)conn.release();await db.end();}
})();
