function showModal(content) {
  const modal = document.createElement("div");
  modal.className = "enterprise-modal";
  modal.innerHTML = `
    <div class="modal-content animate-scale">
      ${content}
    </div>
  `;

  document.body.appendChild(modal);

  // close when click outside
  modal.addEventListener("click", function(e){
    if(e.target.classList.contains("enterprise-modal")){
      closeModal();
    }
  });
}

function closeModal() {
  const modal = document.querySelector(".enterprise-modal");
  if(modal){
    modal.remove();
  }
}
