'use strict';

const welcomeView = document.getElementById('welcomeView');
const appView = document.getElementById('appView');
const noticeDialog = document.getElementById('noticeDialog');
const toast = document.getElementById('toast');
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
}

function showAccountNotice(action) {
  const title = action === 'signup' ? 'Account creation is coming next.' : 'Sign-in is coming next.';
  document.getElementById('dialogTitle').textContent = title;
  document.getElementById('dialogText').textContent =
    'Firebase Authentication has not been connected yet. This preview does not collect, transmit or save passwords or personal account details. We will connect secure registration and sign-in before enabling real accounts.';

  noticeDialog.classList.remove('hidden');
  document.getElementById('dialogOkay').focus();
}

function closeAccountNotice() {
  noticeDialog.classList.add('hidden');
}

document.querySelectorAll('[data-auth]').forEach((button) => {
  button.addEventListener('click', () => showAccountNotice(button.dataset.auth));
});

document.getElementById('closeDialog').addEventListener('click', closeAccountNotice);
document.getElementById('dialogOkay').addEventListener('click', closeAccountNotice);

noticeDialog.addEventListener('click', (event) => {
  if (event.target === noticeDialog) closeAccountNotice();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeAccountNotice();
});

function enterGuestPreview() {
  welcomeView.classList.add('hidden');
  appView.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function returnToWelcome() {
  appView.classList.add('hidden');
  welcomeView.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'instant' });
}

document.getElementById('guestButton').addEventListener('click', enterGuestPreview);
document.getElementById('backButton').addEventListener('click', returnToWelcome);

const sectionDescriptions = {
  Home: 'For you',
  Discover: 'Discover ideas and people',
  Communities: 'Communities to explore',
  Creators: 'Creative voices',
  Business: 'Business connections'
};

document.querySelectorAll('.nav-item[data-section]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.nav-item[data-section]').forEach((item) => {
      item.classList.remove('active');
    });

    button.classList.add('active');

    const section = button.dataset.section;
    document.getElementById('feedTitle').textContent = section;
    document.getElementById('feedSubtitle').textContent =
      sectionDescriptions[section] || section;

    showToast(`${section} preview selected. More features are coming soon.`);
  });
});

document.querySelectorAll('.like-button').forEach((button) => {
  button.addEventListener('click', () => {
    const liked = button.classList.toggle('liked');

    button.innerHTML = liked
      ? '♥ <span>Liked</span>'
      : '♡ <span>Like</span>';

    showToast(liked ? 'Added to your preview likes.' : 'Like removed.');
  });
});

document.querySelectorAll('.comment-button,.share-button,.more-button').forEach((button) => {
  button.addEventListener('click', () => {
    showToast('This interaction will be available in a future ELG-NEXA update.');
  });
});

document.getElementById('composerButton').addEventListener('click', () => {
  showToast('Post publishing will be enabled after account and content services are connected.');
});

document.getElementById('sharePreviewButton').addEventListener('click', () => {
  showToast('This is a preview. Real publishing is not enabled yet.');
});
