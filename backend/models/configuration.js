import mongoose from "mongoose";

const ConfigurationSchema = new mongoose.Schema({
  bin: { type: Number,default:5},
  pallet: { type: Number,default:3 },
  time_slot:{type:Number,default:30},
  created_at:{type:Date,default:Date.now()},
  calendar_interval:{type:Number,default:0},
  palletTimeUnits:{type:String,default:null},
  palletOriginalTime:{type:Number,default:null},
  binTimeUnits:{type:String,default:null},
  binOriginalTime:{type:Number,default:null},
  document:{type:Array,default:[]},
  warehouses:{
    type:[
      {
        name:{type:String,required:true},
        isEnable:{type:Boolean,default:true},
        documents:[
          {
            name:{type:String,required:true},
            isEnable:{type:Boolean,default:true},
            startTime:{type:String,default:"7"},
            endTime:{type:String,default:"20"}
          }
        ]
      }
    ],
    default:[]
  },
  fixedBreaks:{
    type:[
      {
        startTime:{type:String,required:true},
        endTime:{type:String,required:true},
        reason:{type:String,required:true}
      }
    ],
    default:[
      {startTime:"1:30 PM",endTime:"2:00 PM",reason:"Lunch Break"},
      {startTime:"2:00 PM",endTime:"2:30 PM",reason:"Lunch Break"},
      {startTime:"5:30 PM",endTime:"6:00 PM",reason:"Tea Break"}
    ]
  }

})

const Configuration = mongoose.model("Configuration", ConfigurationSchema,"Configuration");

export default Configuration;
