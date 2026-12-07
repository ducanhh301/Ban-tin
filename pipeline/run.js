// node pipeline/run.js collect | digest
const mode = process.argv[2] || 'collect';
const { collect } = await import('./collect.js');
try {
  if (mode === 'collect') await collect();
  else if (mode === 'digest') {
    const { digest } = await import('./digest.js');
    await collect().catch((e) => console.error('[collect] lỗi trước bản tin:', e.message));
    await digest({ wait: !process.argv.includes('--now') });
  } else throw new Error('Chế độ không hợp lệ: ' + mode);
} catch (e) {
  console.error(e);
  process.exit(1);
}
