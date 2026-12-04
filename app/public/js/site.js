// Form công khai: hiện ô "Khác" khi chọn; chống bấm gửi 2 lần.
(function () {
  document.querySelectorAll('input[type=checkbox][data-other]').forEach(function (cb) {
    var id = cb.getAttribute('data-other');
    if (!id) return;
    var other = document.getElementById(id);
    if (!other) return;
    var sync = function () {
      other.classList.toggle('is-hidden', !cb.checked);
      if (cb.checked) other.focus();
    };
    cb.addEventListener('change', sync);
  });

  document.querySelectorAll('form[data-once]').forEach(function (form) {
    form.addEventListener('submit', function () {
      var btn = form.querySelector('button[type=submit]');
      if (btn) {
        setTimeout(function () { btn.disabled = true; btn.textContent = 'Đang gửi...'; }, 0);
      }
    });
  });
})();
