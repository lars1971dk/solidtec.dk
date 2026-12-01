import { authorized } from '../lib/core.js';
import { prune, pruneContacts } from '../lib/storage.js';
import { pruneLoginState } from '../lib/dashboard-auth.js';
import { pruneContactLimits } from '../lib/contact-limit.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'GET' || !authorized(req.headers.authorization,process.env.CRON_SECRET)) return res.status(401).end();
  try { return res.status(200).json({removed:await prune(),contactsRemoved:await pruneContacts(),loginStateRemoved:await pruneLoginState(),contactLimitsRemoved:await pruneContactLimits()}); } catch { return res.status(503).end(); }
}
