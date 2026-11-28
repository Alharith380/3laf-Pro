const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.findMany({ select: { id: true, phone: true, role: true, status: true, fullName: true }, take: 15, orderBy: { createdAt: 'desc' } })
  .then(r => { console.log(JSON.stringify(r, null, 2)); return p.$disconnect(); })
  .catch(e => { console.error(e.message); process.exit(1); });
