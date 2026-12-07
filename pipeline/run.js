// node pipeline/run.js collect | digest | announce [--now]
const mode = process.argv[2] || 'collect';
const wait = !process.argv.includes('--now');
try {
  if (mode === 'collect') await (await import('./collect.js')).collect();
  else if (mode === 'digest') {
    await (await import('./collect.js')).collect().catch((e) => console.error('[collect] lỗi trước bản tin:', e.message));
    await (await import('./digest.js')).digest();
  } else if (mode === 'announce') await (await import('./digest.js')).announce({ wait });
  else throw new Error('Chế độ không hợp lệ: ' + mode);
  process.exit(0); // thoát hẳn, không chờ kết nối mạng còn treo
} catch (e) {
  console.error(e);
  process.exit(1);
}
