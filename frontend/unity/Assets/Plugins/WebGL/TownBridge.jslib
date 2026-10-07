mergeInto(LibraryManager.library, {
  TownPublish: function (json) {
    if (window.languageTown) window.languageTown.receive(JSON.parse(UTF8ToString(json)));
  }
});
