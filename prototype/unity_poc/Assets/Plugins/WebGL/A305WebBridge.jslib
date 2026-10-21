// Unity → 페이지 JavaScript. 실제 처리는 WebGL 템플릿의 poc-bridge.js(window.A305Bridge)가 맡고 여기는 넘기기만 한다.
mergeInto(LibraryManager.library, {
  A305_SendToBrowser: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    if (window.A305Bridge) {
      window.A305Bridge.receive(json);
    } else {
      console.warn("[A305] window.A305Bridge가 없어 명령을 버림", json);
    }
  }
});
