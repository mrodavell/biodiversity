import * as Yup from "yup";

export const campusSpeciesSchema = Yup.object().shape({
  campus: Yup.string().required("Campus is required"),
  species: Yup.string().required("Species is required"),
  longitude: Yup.number().nullable().transform((value, originalValue) => (originalValue === "" ? null : value)),
  latitude: Yup.number().nullable().transform((value, originalValue) => (originalValue === "" ? null : value)),
});
