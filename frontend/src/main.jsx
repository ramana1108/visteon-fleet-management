import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { createStore } from 'redux'
import { myReducer } from './context/reducers/index.js'
import { Provider } from 'react-redux'
import store from './utils/redux/store.jsx'
import { BrowserRouter } from 'react-router-dom'
// import store from './utils/redux/store.jsx'

// const myStore=createStore(myReducer, window.__REDUX_DEVTOOLS_EXTENSION__ && window.__REDUX_DEVTOOLS_EXTENSION__())

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
     <Provider store={store}>
     <BrowserRouter>
 <App />
     </BrowserRouter>

     </Provider>
   
  </React.StrictMode>,
)
